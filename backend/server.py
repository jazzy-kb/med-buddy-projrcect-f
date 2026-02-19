import logging
from pathlib import Path
from typing import List, Optional, Union
from datetime import datetime, timezone, timedelta
from uuid import uuid4
import os
import re

# --- IMPORTS ---
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr
from passlib.context import CryptContext
import jwt
from deep_translator import GoogleTranslator

# --- SETUP ---
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
db_name = os.environ.get('DB_NAME', 'medication_db')

client = AsyncIOMotorClient(mongo_url)
db = client[db_name]

app = FastAPI()
api_router = APIRouter(prefix="/api")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'your-secret-key')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7

# --- HELPER FUNCTIONS ---

def process_language(text: str):
    """Detects Hindi and translates to English. Returns (english_text, is_hindi)."""
    if not text:
        return "", False

    # Count Hindi (Devanagari) characters vs Latin characters
    hindi_chars = sum(1 for c in text if '\u0900' <= c <= '\u097f')
    latin_chars = sum(1 for c in text if c.isascii() and c.isalpha())

    # Only treat as Hindi if Devanagari characters are the majority
    if hindi_chars > 0 and hindi_chars >= latin_chars:
        try:
            translated = GoogleTranslator(source='auto', target='en').translate(text)
            # If translation is same as input, it was likely English
            if translated.strip().lower() == text.strip().lower():
                return text, False
            return translated, True
        except Exception as e:
            print(f"Translation failed: {e}")
            return text, False

    return text, False

def check_medication_intent(text: str):
    """Checks if the user said they TOOK a medicine. English + Romanized Hindi."""
    text = text.lower().strip()

    # Skip if it's a "missed/not taken" message
    neg = ["nahi", "nhi", "nai", "nahin", "nhin", "miss", "bhul", "forgot",
           "skip", "didn", "not ", "haven", "chhod", "chod"]
    if any(w in text for w in neg):
        return False, None

    patterns = [
        # English
        r"(?:i\s+)?took\s+(?:my\s+|the\s+)?(.*)",
        r"(?:i\s+)?(?:have\s+)?taken\s+(?:my\s+|the\s+)?(.*)",
        r"(?:i\s+)?ate\s+(?:my\s+|the\s+)?(.*)",
        r"(?:i\s+)?had\s+(?:my\s+|the\s+)?(.*)",
        r"(?:i\s+)?(?:just\s+)?finished\s+(?:my\s+|the\s+)?(.*)",
        r"(?:i\s+)?already\s+took\s+(.*)",
        r"(.+?)\s+(?:is\s+)?done",
        r"(.+?)\s+taken",
        r"(.+?)\s+took",
        # Hindi: "mene [med] kha li / le li / khayi / khai / li"
        r"(?:mene|maine|meine|mne|me)\s+(.+?)\s+(?:kha\s*(?:li|liya|ya|gaya|gayi|chuka|chuki)|le\s*(?:li|liya|ya|gaya|gayi)|khayi|khai|li)\b",
        r"(.+?)\s+kha\s*(?:li|liya|ya|gaya|gayi|chuka|chuki)\b",
        r"(.+?)\s+le\s*(?:li|liya|ya|gaya|gayi)\b",
        r"(.+?)\s+khayi\b",
        r"(.+?)\s+khai\b",
        r"kha\s*(?:li|liya|ya)\s+(.*)",
        r"le\s*(?:li|liya|ya)\s+(.*)",
        r"khayi\s+(.*)",
        r"khai\s+(.*)",
    ]

    ignored = [
        "today", "now", "just", "my", "the", "hai", "h", "ha", "hain",
        "mene", "maine", "meine", "mne", "me", "i", "have", "already",
        "medicine", "tablet", "pill", "dawai", "goli", "dawa",
        "morning", "evening", "night", "subah", "shaam", "raat",
    ]

    for p in patterns:
        m = re.search(p, text)
        if m:
            name = m.group(1).strip()
            for w in ignored:
                name = re.sub(r'\b' + re.escape(w) + r'\b', '', name).strip()
            name = re.sub(r'\s+', ' ', name).strip()
            if name:
                return True, name
    return False, None


def check_missed_medication_intent(text: str):
    """Checks if the user MISSED / didn't take a medicine. English + Romanized Hindi."""
    text = text.lower().strip()

    patterns = [
        # English
        r"(?:i\s+)?missed\s+(?:my\s+|the\s+)?(.*)",
        r"(?:i\s+)?skip(?:ped)?\s+(?:my\s+|the\s+)?(.*)",
        r"(?:i\s+)?forgot\s+(?:to\s+(?:take|eat)\s+)?(?:my\s+|the\s+)?(.*)",
        r"(?:i\s+)?didn'?t\s+(?:take|eat|have)\s+(?:my\s+|the\s+)?(.*)",
        r"(?:i\s+)?have\s*n'?t\s+taken\s+(?:my\s+|the\s+)?(.*)",
        r"(?:i\s+)?could\s*n'?t\s+(?:take|eat)\s+(?:my\s+|the\s+)?(.*)",
        r"not\s+taken?\s+(?:my\s+|the\s+)?(.*)",
        r"(.+?)\s+missed\b",
        r"(.+?)\s+skip(?:ped)?\b",
        # Hindi: "mene [med] nahi/nhi/nai khayi/li/kha/khaya"
        r"(?:mene|maine|meine|mne|me)\s+(.+?)\s+(?:nahi|nhi|nai|nahin|nhin)\s+(?:khayi|khai|kha|li|liya|khaya|kha\s*li|kha\s*ya|le\s*li|le\s*ya)",
        # "[med] nahi/nhi khayi" without mene
        r"(.+?)\s+(?:nahi|nhi|nai|nahin|nhin)\s+(?:khayi|khai|kha|li|liya|khaya|kha\s*li|kha\s*ya|le\s*li|le\s*ya)",
        # "nahi khayi [med]"
        r"(?:nahi|nhi|nai|nahin|nhin)\s+(?:khayi|khai|kha|li|liya|khaya|kha\s*li|le\s*li)\s+(.*)",
        # bhul gaya/gayi
        r"(?:mene|maine|meine|mne|me)?\s*(.+?)\s+bhul\s+(?:gaya|gayi|gaye|gya|gyi)",
        r"bhul\s+(?:gaya|gayi|gaye|gya|gyi)\s+(.*)",
        # chhod di/diya
        r"(?:mene|maine|meine|mne|me)?\s*(.+?)\s+(?:chhod|chod|chhor)\s*(?:di|diya|diye)",
        r"(?:chhod|chod|chhor)\s*(?:di|diya|diye)\s+(.*)",
        # skip kiya/ki
        r"(?:mene|maine|meine|mne|me)\s+(.+?)\s+skip\s+(?:kiya|ki|kar\s*diya)",
        r"(.+?)\s+skip\s+(?:kiya|ki|kar\s*diya)",
    ]

    ignored = [
        "today", "now", "just", "my", "the", "hai", "h", "ha", "hain",
        "mene", "maine", "meine", "mne", "me", "i", "have", "to", "take", "eat",
        "medicine", "tablet", "pill", "dawai", "goli", "dawa",
        "morning", "evening", "night", "subah", "shaam", "raat",
        "khana", "khaya", "lunch", "food", "meal", "breakfast", "dinner",
        "nashta", "roti", "water", "pani", "paani", "piya", "pina",
    ]

    for p in patterns:
        m = re.search(p, text)
        if m:
            name = m.group(1).strip()
            for w in ignored:
                name = re.sub(r'\b' + re.escape(w) + r'\b', '', name).strip()
            name = re.sub(r'\s+', ' ', name).strip()
            if name:
                return True, name
    return False, None


def check_missed_lunch_intent(text: str):
    """Checks if the user missed lunch/food."""
    text = text.lower()
    missed_words = [
        "missed", "skip", "skipped", "didn't", "not",
        "nahi", "nhi", "nai", "nahin", "nhin",
        "bhul", "forgot", "haven't", "couldn't",
    ]
    lunch_words = [
        "lunch", "khana", "khaya", "food", "meal", "breakfast", "dinner",
        "nashta", "brunch", "tiffin", "dabba", "roti",
    ]
    return any(w in text for w in missed_words) and any(w in text for w in lunch_words)


def check_missed_water_intent(text: str):
    """Checks if the user said they didn't drink water."""
    text = text.lower()
    neg_words = [
        "nahi", "nhi", "nai", "nahin", "nhin",
        "missed", "skip", "skipped", "didn't", "not",
        "bhul", "forgot", "haven't", "couldn't",
    ]
    water_words = ["water", "paani", "pani", "piya", "pina"]
    return any(w in text for w in neg_words) and any(w in text for w in water_words)


def check_water_intent(text: str):
    """Checks if the user drank water (positive)."""
    text = text.lower()
    # Skip if it's a "missed water" message
    neg_words = [
        "nahi", "nhi", "nai", "nahin", "nhin",
        "missed", "skip", "skipped", "didn't", "not",
        "bhul", "forgot", "haven't", "couldn't",
    ]
    if any(w in text for w in neg_words):
        return False, 0
    water_keywords = [
        "water", "paani", "pani", "glass", "glasses",
        "hydrat", "piya", "pi liya", "pi li",
    ]
    if any(kw in text for kw in water_keywords):
        num_match = re.search(r'(\d+)', text)
        glasses = int(num_match.group(1)) if num_match else 1
        return True, glasses
    return False, 0


def check_lunch_intent(text: str):
    """Checks if the user ate lunch/food (positive)."""
    text = text.lower()
    missed_words = [
        "missed", "skip", "skipped", "didn't", "not",
        "nahi", "nhi", "nai", "nahin", "nhin",
        "bhul", "forgot", "haven't", "couldn't",
    ]
    if any(w in text for w in missed_words):
        return False
    lunch_keywords = [
        "lunch", "khana", "food", "eaten", "meal", "breakfast",
        "dinner", "nashta", "brunch", "tiffin", "dabba", "roti",
    ]
    eaten_patterns = [
        r"(?:had|ate|eaten|finished)\s+(?:my\s+)?(?:lunch|food|meal|breakfast|dinner)",
        r"khana\s+kha\s*(?:li|liya|ya|gaya|gayi)",
        r"lunch\s+(?:ho\s+gaya|kar\s+(?:li|liya))",
        r"nashta\s+(?:ho\s+gaya|kar\s+(?:li|liya))",
    ]
    if any(re.search(p, text) for p in eaten_patterns):
        return True
    return any(kw in text for kw in lunch_keywords)


def fuzzy_match_medication(detected_name: str, medications: list):
    """Match detected medicine name against user's actual medications.
    Uses multi-pass matching: exact > contains > first-word, with best-fit selection."""
    detected_lower = detected_name.lower().strip()
    if not detected_lower:
        return None

    # Pass 1: Exact match
    for med in medications:
        if detected_lower == med["name"].lower().strip():
            return med

    # Pass 2: Full containment (one name inside the other)
    partial_matches = []
    for med in medications:
        med_name_lower = med["name"].lower().strip()
        if detected_lower in med_name_lower or med_name_lower in detected_lower:
            partial_matches.append(med)
    if len(partial_matches) == 1:
        return partial_matches[0]
    if len(partial_matches) > 1:
        # Pick the one closest in length to the detected name
        partial_matches.sort(key=lambda m: abs(len(m["name"]) - len(detected_name)))
        return partial_matches[0]

    # Pass 3: First word match (e.g., "dolo" matches "Dolo 650")
    detected_first = detected_lower.split()[0]
    first_word_matches = []
    for med in medications:
        med_first = med["name"].lower().strip().split()[0]
        if detected_first == med_first:
            first_word_matches.append(med)
    if len(first_word_matches) == 1:
        return first_word_matches[0]
    if len(first_word_matches) > 1:
        # Multiple meds share first word (e.g., "vitamin c", "vitamin d")
        # Try matching second word too
        detected_words = detected_lower.split()
        if len(detected_words) > 1:
            for med in first_word_matches:
                med_words = med["name"].lower().strip().split()
                if len(med_words) > 1 and med_words[1] == detected_words[1]:
                    return med
        # Fallback: closest length
        first_word_matches.sort(key=lambda m: abs(len(m["name"]) - len(detected_name)))
        return first_word_matches[0]

    return None

# --- MODELS ---

class UserRegister(BaseModel):
    name: str
    email: EmailStr
    password: str
    age: Optional[Union[int, str]] = None # Allow string "25" or int 25
    phone: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class MedicationCreate(BaseModel):
    name: str
    dosage: str
    frequency: str
    times: Union[List[str], str] # Allow list or single string
    instructions: Optional[str] = None
    quantity: Optional[int] = None        # total pills remaining
    pills_per_dose: Optional[int] = 1     # pills consumed per dose

class Medication(BaseModel):
    id: str
    user_email: str
    name: str
    dosage: str
    frequency: str
    times: List[str]
    instructions: Optional[str] = None
    quantity: Optional[int] = None
    pills_per_dose: Optional[int] = 1
    created_at: str

class DailyTrackerCreate(BaseModel):
    medication_id: Optional[str] = None
    taken: bool = True
    taken_at: Optional[str] = None
    missed: bool = False

# Relaxed models to fix 422 Errors
class WaterIntakeRequest(BaseModel):
    glasses: int = 1 

class LunchRequest(BaseModel):
    eaten: bool = True

class ChatRequest(BaseModel):
    message: str
    language: str = "en"  # "en" or "hi" — sent by frontend

class MessageCreate(BaseModel):
    doctor_name: str
    message: str

class AppointmentCreate(BaseModel):
    doctor_name: str
    date: str
    time: str
    reason: Optional[str] = None
    type: str = "consultation"

class ProfileUpdate(BaseModel):
    name: str
    email: Optional[str] = None
    age: Optional[Union[int, str]] = None
    phone: Optional[str] = None
    diseases: Optional[List[str]] = []

class FamilyMemberCreate(BaseModel):
    name: str
    relationship: str
    phone: str
    age: Optional[Union[int, str]] = None
    notes: Optional[str] = None

# --- AUTH ROUTES ---

def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email = payload.get("sub")
        user = await db.users.find_one({"email": email}, {"_id": 0})
        if not user: raise HTTPException(status_code=401, detail="User not found")
        return user
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")

@api_router.post("/auth/register")
async def register(user: UserRegister):
    existing = await db.users.find_one({"email": user.email})
    if existing: raise HTTPException(status_code=400, detail="Email registered")
    
    # Handle Age conversion safely
    age_val = user.age
    if isinstance(age_val, str) and age_val.isdigit():
        age_val = int(age_val)
    elif isinstance(age_val, str):
        age_val = None

    user_doc = user.dict()
    user_doc["age"] = age_val
    user_doc["password"] = pwd_context.hash(user.password)
    user_doc["created_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.users.insert_one(user_doc)
    return {"token": create_access_token({"sub": user.email}), "name": user.name, "email": user.email}

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email})
    if not user or not pwd_context.verify(credentials.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return {"token": create_access_token({"sub": user["email"]}), "name": user["name"], "email": user["email"]}

# --- MEDICATION ROUTES ---

@api_router.get("/medications", response_model=List[Medication])
async def get_medications(current_user: dict = Depends(get_current_user)):
    meds = await db.medications.find({"user_email": current_user["email"]}, {"_id": 0}).to_list(1000)
    return [Medication(**med) for med in meds]

@api_router.post("/medications", response_model=Medication)
async def create_medication(med: MedicationCreate, current_user: dict = Depends(get_current_user)):
    # Handle times if it comes as string
    times_list = med.times if isinstance(med.times, list) else [med.times]
    
    med_doc = {
        "id": str(uuid4()),
        "user_email": current_user["email"],
        "name": med.name,
        "dosage": med.dosage,
        "frequency": med.frequency,
        "times": times_list,
        "instructions": med.instructions,
        "quantity": med.quantity,
        "pills_per_dose": med.pills_per_dose or 1,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.medications.insert_one(med_doc)
    return Medication(**med_doc)

# [FIX] Added DELETE route
@api_router.delete("/medications/{med_id}")
async def delete_medication(med_id: str, current_user: dict = Depends(get_current_user)):
    result = await db.medications.delete_one({"id": med_id, "user_email": current_user["email"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Medication not found")
    return {"message": "Deleted successfully"}

@api_router.put("/medications/{med_id}", response_model=Medication)
async def update_medication(med_id: str, med: MedicationCreate, current_user: dict = Depends(get_current_user)):
    times_list = med.times if isinstance(med.times, list) else [med.times]
    result = await db.medications.update_one(
        {"id": med_id, "user_email": current_user["email"]},
        {"$set": {
            "name": med.name,
            "dosage": med.dosage,
            "frequency": med.frequency,
            "times": times_list,
            "instructions": med.instructions,
            "quantity": med.quantity,
            "pills_per_dose": med.pills_per_dose or 1,
        }}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Medication not found")
    updated = await db.medications.find_one({"id": med_id, "user_email": current_user["email"]}, {"_id": 0})
    return Medication(**updated)

@api_router.get("/medications/refills")
async def get_medication_refills(current_user: dict = Depends(get_current_user)):
    """Return medications that need refilling soon."""
    meds = await db.medications.find(
        {"user_email": current_user["email"]}, {"_id": 0}
    ).to_list(1000)

    refills = []
    for med in meds:
        quantity = med.get("quantity")
        if quantity is None:
            continue  # skip meds without quantity tracking

        pills_per_dose = med.get("pills_per_dose", 1) or 1
        doses_per_day = len(med.get("times", [])) or 1
        daily_consumption = pills_per_dose * doses_per_day
        days_left = quantity / daily_consumption if daily_consumption > 0 else 0
        days_left = round(days_left, 1)

        if days_left <= 0:
            urgency = "empty"
        elif days_left <= 3:
            urgency = "critical"
        elif days_left <= 7:
            urgency = "warning"
        elif days_left <= 14:
            urgency = "info"
        else:
            urgency = "ok"

        refills.append({
            "id": med.get("id"),
            "name": med.get("name"),
            "dosage": med.get("dosage"),
            "quantity": quantity,
            "pills_per_dose": pills_per_dose,
            "doses_per_day": doses_per_day,
            "days_left": days_left,
            "urgency": urgency,
        })

    # Sort by urgency (most urgent first)
    urgency_order = {"empty": 0, "critical": 1, "warning": 2, "info": 3, "ok": 4}
    refills.sort(key=lambda r: urgency_order.get(r["urgency"], 5))

    return refills

# --- TRACKER ROUTES ---

@api_router.get("/tracker/today")
async def get_today_tracker(current_user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).date().isoformat()
    water = await db.water_intake.find_one({"user_email": current_user["email"], "date": today})
    lunch = await db.lunch_tracker.find_one({"user_email": current_user["email"], "date": today})
    med_tracking = await db.daily_tracker.find(
        {"user_email": current_user["email"], "date": today}, {"_id": 0}
    ).to_list(1000)

    return {
        "water": water.get("glasses", 0) if water else 0,
        "lunch": lunch.get("eaten", False) if lunch else False,
        "medications": med_tracking,
    }

# [FIX] Added Medication Tracker route
@api_router.post("/tracker/medication")
async def track_medication_status(tracker: DailyTrackerCreate, current_user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).date().isoformat()

    # Check if this dose was already tracked today (to avoid double-decrement)
    existing = await db.daily_tracker.find_one({
        "user_email": current_user["email"],
        "date": today,
        "medication_id": tracker.medication_id,
    })
    already_taken = existing.get("taken", False) if existing else False

    await db.daily_tracker.update_one(
        {
            "user_email": current_user["email"],
            "date": today,
            "medication_id": tracker.medication_id,
        },
        {
            "$set": {
                "taken": tracker.taken,
                "missed": tracker.missed,
                "taken_at": tracker.taken_at,
            }
        },
        upsert=True,
    )

    # Decrement pill quantity when newly marked as taken
    if tracker.taken and not already_taken and tracker.medication_id:
        med = await db.medications.find_one({
            "id": tracker.medication_id,
            "user_email": current_user["email"],
        })
        if med and med.get("quantity") is not None and med["quantity"] > 0:
            pills = med.get("pills_per_dose", 1) or 1
            new_qty = max(0, med["quantity"] - pills)
            await db.medications.update_one(
                {"id": tracker.medication_id, "user_email": current_user["email"]},
                {"$set": {"quantity": new_qty}}
            )

    return {"message": "Medication tracked"}

@api_router.post("/tracker/water")
async def track_water(request: WaterIntakeRequest, current_user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).date().isoformat()
    await db.water_intake.update_one(
        {"user_email": current_user["email"], "date": today},
        {"$inc": {"glasses": request.glasses}},
        upsert=True
    )
    return {"message": "Water tracked"}

@api_router.post("/tracker/lunch")
async def track_lunch(request: LunchRequest, current_user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).date().isoformat()
    await db.lunch_tracker.update_one(
        {"user_email": current_user["email"], "date": today},
        {"$set": {"eaten": request.eaten}},
        upsert=True
    )
    return {"message": "Lunch tracked"}

# --- ADHERENCE HISTORY ROUTE ---

@api_router.get("/tracker/history")
async def get_tracker_history(current_user: dict = Depends(get_current_user)):
    """Return 365 days of medication adherence data for the heatmap calendar."""
    today = datetime.now(timezone.utc).date()
    start_date = today - timedelta(days=364)

    # Get all user medications
    meds = await db.medications.find(
        {"user_email": current_user["email"]}, {"_id": 0}
    ).to_list(1000)
    total_medications = len(meds)

    # Get all tracker entries in the date range
    all_tracking = await db.daily_tracker.find(
        {
            "user_email": current_user["email"],
            "date": {"$gte": start_date.isoformat(), "$lte": today.isoformat()},
        },
        {"_id": 0},
    ).to_list(100000)

    # Group by date
    by_date = {}
    for entry in all_tracking:
        d = entry.get("date", "")
        if d not in by_date:
            by_date[d] = {"taken": 0, "missed": 0}
        if entry.get("taken"):
            by_date[d]["taken"] += 1
        if entry.get("missed"):
            by_date[d]["missed"] += 1

    # Build history dict with adherence levels
    history = {}
    for single_date_offset in range(365):
        d = (start_date + timedelta(days=single_date_offset)).isoformat()
        if d in by_date:
            taken = by_date[d]["taken"]
            missed = by_date[d]["missed"]
            total = taken + missed
            ratio = taken / total if total > 0 else 0
            if ratio >= 1.0:
                level = 4
            elif ratio >= 0.75:
                level = 3
            elif ratio >= 0.5:
                level = 2
            elif ratio > 0:
                level = 1
            else:
                level = 0
            history[d] = {"taken": taken, "missed": missed, "total": total, "level": level}
        else:
            history[d] = {"taken": 0, "missed": 0, "total": 0, "level": 0}

    # Calculate streaks and stats
    current_streak = 0
    longest_streak = 0
    temp_streak = 0
    total_days_tracked = 0
    total_taken = 0
    total_possible = 0

    for single_date_offset in range(365):
        d = (start_date + timedelta(days=single_date_offset)).isoformat()
        entry = history[d]
        if entry["total"] > 0:
            total_days_tracked += 1
            total_taken += entry["taken"]
            total_possible += entry["total"]
            if entry["level"] >= 3:  # 75%+ adherence counts for streak
                temp_streak += 1
                longest_streak = max(longest_streak, temp_streak)
            else:
                temp_streak = 0
        else:
            temp_streak = 0

    # Current streak: count backwards from today
    for single_date_offset in range(364, -1, -1):
        d = (start_date + timedelta(days=single_date_offset)).isoformat()
        entry = history[d]
        if entry["total"] > 0 and entry["level"] >= 3:
            current_streak += 1
        elif entry["total"] > 0:
            break
        # Skip days with no data (weekends, no meds assigned yet, etc.)

    adherence_rate = round((total_taken / total_possible * 100), 1) if total_possible > 0 else 0

    return {
        "history": history,
        "total_medications": total_medications,
        "stats": {
            "current_streak": current_streak,
            "longest_streak": longest_streak,
            "adherence_rate": adherence_rate,
            "total_days_tracked": total_days_tracked,
        },
    }

# --- REMINDERS ROUTE ---

@api_router.get("/reminders")
async def get_reminders(current_user: dict = Depends(get_current_user)):
    meds = await db.medications.find({"user_email": current_user["email"]}, {"_id": 0}).to_list(1000)
    appointments = await db.appointments.find(
        {"user_email": current_user["email"]}, {"_id": 0}
    ).to_list(1000)
    return {"medications": meds, "appointments": appointments}

# --- MESSAGES ROUTES ---

@api_router.get("/messages")
async def get_messages(current_user: dict = Depends(get_current_user)):
    messages = await db.messages.find(
        {"user_email": current_user["email"]}, {"_id": 0}
    ).to_list(1000)
    return messages

@api_router.post("/messages")
async def send_message(msg: MessageCreate, current_user: dict = Depends(get_current_user)):
    msg_doc = {
        "id": str(uuid4()),
        "user_email": current_user["email"],
        "doctor_name": msg.doctor_name,
        "message": msg.message,
        "reply": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.messages.insert_one(msg_doc)
    msg_doc.pop("_id", None)
    return msg_doc

# --- APPOINTMENTS ROUTES ---

@api_router.get("/appointments")
async def get_appointments(current_user: dict = Depends(get_current_user)):
    appointments = await db.appointments.find(
        {"user_email": current_user["email"]}, {"_id": 0}
    ).to_list(1000)
    return appointments

@api_router.post("/appointments")
async def create_appointment(appt: AppointmentCreate, current_user: dict = Depends(get_current_user)):
    appt_doc = {
        "id": str(uuid4()),
        "user_email": current_user["email"],
        "doctor_name": appt.doctor_name,
        "date": appt.date,
        "time": appt.time,
        "reason": appt.reason,
        "type": appt.type,
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.appointments.insert_one(appt_doc)
    appt_doc.pop("_id", None)
    return appt_doc

# --- PROFILE ROUTES ---

@api_router.get("/profile")
async def get_profile(current_user: dict = Depends(get_current_user)):
    return {
        "name": current_user.get("name", ""),
        "email": current_user.get("email", ""),
        "age": current_user.get("age"),
        "phone": current_user.get("phone", ""),
        "diseases": current_user.get("diseases", []),
    }

@api_router.put("/profile")
async def update_profile(profile: ProfileUpdate, current_user: dict = Depends(get_current_user)):
    age_val = profile.age
    if isinstance(age_val, str) and age_val.isdigit():
        age_val = int(age_val)
    elif isinstance(age_val, str):
        age_val = None

    await db.users.update_one(
        {"email": current_user["email"]},
        {"$set": {
            "name": profile.name,
            "age": age_val,
            "phone": profile.phone,
            "diseases": profile.diseases or [],
        }}
    )
    return {"message": "Profile updated successfully"}

# --- FAMILY MEMBER ROUTES ---

@api_router.get("/family")
async def get_family_members(current_user: dict = Depends(get_current_user)):
    members = await db.family_members.find(
        {"user_email": current_user["email"]}, {"_id": 0}
    ).to_list(1000)
    return members

@api_router.post("/family")
async def add_family_member(member: FamilyMemberCreate, current_user: dict = Depends(get_current_user)):
    age_val = member.age
    if isinstance(age_val, str) and age_val.isdigit():
        age_val = int(age_val)
    elif isinstance(age_val, str):
        age_val = None

    member_doc = {
        "id": str(uuid4()),
        "user_email": current_user["email"],
        "name": member.name,
        "relationship": member.relationship,
        "phone": member.phone,
        "age": age_val,
        "notes": member.notes,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.family_members.insert_one(member_doc)
    member_doc.pop("_id", None)
    return member_doc

@api_router.delete("/family/{member_id}")
async def delete_family_member(member_id: str, current_user: dict = Depends(get_current_user)):
    result = await db.family_members.delete_one({"id": member_id, "user_email": current_user["email"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Family member not found")
    return {"message": "Family member removed"}

@api_router.get("/family/sos-contacts")
async def get_sos_contacts(current_user: dict = Depends(get_current_user)):
    members = await db.family_members.find(
        {"user_email": current_user["email"], "phone": {"$exists": True, "$ne": ""}},
        {"_id": 0, "name": 1, "phone": 1, "relationship": 1}
    ).to_list(1000)
    return members

@api_router.put("/family/{member_id}")
async def update_family_member(member_id: str, member: FamilyMemberCreate, current_user: dict = Depends(get_current_user)):
    age_val = member.age
    if isinstance(age_val, str) and age_val.isdigit():
        age_val = int(age_val)
    elif isinstance(age_val, str):
        age_val = None

    result = await db.family_members.update_one(
        {"id": member_id, "user_email": current_user["email"]},
        {"$set": {
            "name": member.name,
            "relationship": member.relationship,
            "phone": member.phone,
            "age": age_val,
            "notes": member.notes,
        }}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Family member not found")
    updated = await db.family_members.find_one({"id": member_id, "user_email": current_user["email"]}, {"_id": 0})
    return updated

# --- CHAT ROUTE ---

@api_router.post("/chat")
async def chat_process(request: ChatRequest, current_user: dict = Depends(get_current_user)):
    try:
        user_text = request.message
        user_lang = request.language  # "en" or "hi"
        today = datetime.now(timezone.utc).date().isoformat()

        # 1. Always translate to English for processing
        english_text, _ = process_language(user_text)
        # Also try raw text for Romanized Hindi (e.g., "mene dolo le li")
        raw_lower = user_text.lower()

        # 2. Get user's medications from DB
        user_meds = await db.medications.find(
            {"user_email": current_user["email"]}, {"_id": 0}
        ).to_list(1000)

        response_text = ""
        action = None
        matched_med = None
        med_taken = False
        med_name = None

        # Pre-compute missed medication intent (used in step 4)
        missed_med, missed_med_name = check_missed_medication_intent(english_text)
        if not missed_med:
            missed_med, missed_med_name = check_missed_medication_intent(raw_lower)

        # 3. Check MISSED lunch/food intent FIRST (so "khana nhi khaya" isn't treated as a med)
        if check_missed_lunch_intent(english_text) or check_missed_lunch_intent(raw_lower):
            await db.lunch_tracker.update_one(
                {"user_email": current_user["email"], "date": today},
                {"$set": {"eaten": False}},
                upsert=True,
            )
            response_text = "Lunch marked as not eaten."
            action = "lunch_missed"

        # 3b. Check MISSED water intent
        elif check_missed_water_intent(english_text) or check_missed_water_intent(raw_lower):
            response_text = "Noted! Please remember to drink water regularly."
            action = "water_missed"

        # 4. Check MISSED medication intent
        elif missed_med and missed_med_name:
            matched_med = fuzzy_match_medication(missed_med_name, user_meds)
            if matched_med:
                await db.daily_tracker.update_one(
                    {
                        "user_email": current_user["email"],
                        "date": today,
                        "medication_id": matched_med["id"],
                    },
                    {
                        "$set": {
                            "taken": False,
                            "missed": True,
                            "taken_at": None,
                        }
                    },
                    upsert=True,
                )
                response_text = f"{matched_med['name']} marked as missed."
                action = "medication_missed"
                med_name = missed_med_name
            else:
                response_text = f"You said you missed {missed_med_name}, but it's not in your medication list."
                action = "medication_not_found"
                med_name = missed_med_name

        # 5. Check lunch EATEN intent (before medication to avoid "khana" being treated as a med)
        elif check_lunch_intent(english_text) or check_lunch_intent(raw_lower):
            await db.lunch_tracker.update_one(
                {"user_email": current_user["email"], "date": today},
                {"$set": {"eaten": True}},
                upsert=True,
            )
            response_text = "Lunch marked as eaten!"
            action = "lunch_tracked"

        # 6. Check water intent
        elif check_water_intent(english_text)[0] or check_water_intent(raw_lower)[0]:
            _, glasses = check_water_intent(english_text)
            if glasses == 0:
                _, glasses = check_water_intent(raw_lower)
            await db.water_intake.update_one(
                {"user_email": current_user["email"], "date": today},
                {"$inc": {"glasses": glasses}},
                upsert=True,
            )
            response_text = f"Logged {glasses} glass(es) of water."
            action = "water_tracked"

        # 7. Check medication TAKEN intent
        else:
            med_taken, med_name = check_medication_intent(english_text)
            if not med_taken:
                med_taken, med_name = check_medication_intent(raw_lower)
            if med_taken and med_name:
                matched_med = fuzzy_match_medication(med_name, user_meds)
                if matched_med:
                    await db.daily_tracker.update_one(
                        {
                            "user_email": current_user["email"],
                            "date": today,
                            "medication_id": matched_med["id"],
                        },
                        {
                            "$set": {
                                "taken": True,
                                "missed": False,
                                "taken_at": datetime.now(timezone.utc).isoformat(),
                            }
                        },
                        upsert=True,
                    )
                    response_text = f"Done! {matched_med['name']} ({matched_med.get('dosage', '')}) marked as taken."
                    action = "medication_taken"
                else:
                    await db.medication_logs.insert_one({
                        "user_email": current_user["email"],
                        "medicine": med_name,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        "original_text": user_text,
                    })
                    response_text = f"Noted! You took {med_name}, but it's not in your medication list. Add it from the Medications page."
                    action = "medication_logged"

            else:
                response_text = "I'm your health assistant. Tell me things like:\n- 'Mene Dolo kha li' or 'I took Paracetamol'\n- 'I missed Dolo' or 'Dolo nahi khayi'\n- 'I had lunch' or 'Khana kha liya'\n- 'I missed lunch' or 'Khana nahi khaya'\n- 'I drank 3 glasses of water' or 'Me pani pi liya'\n- 'I didn't drink water' or 'Pani nahi piya'"
                action = "no_action"

        # 8. Translate response to user's chosen language
        if user_lang == "hi":
            try:
                response_text = GoogleTranslator(source='en', target='hi').translate(response_text)
            except:
                pass

        return {
            "response": response_text,
            "action": action,
            "detected_medication": med_name,
            "matched_medication": matched_med["name"] if matched_med else None,
        }

    except Exception as e:
        print(f"Chat Error: {e}")
        return {"response": "Sorry, I encountered an error.", "action": "error", "error": str(e)}

app.include_router(api_router)

# CORS - Allow frontend origin
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
