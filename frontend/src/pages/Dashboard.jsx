import { useState, useEffect } from 'react';
import axios from 'axios';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Clock, Pill, Calendar, Droplet, AlertTriangle, Package, Timer } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import ProgressRing from '@/components/ProgressRing';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const URGENCY_COLORS = {
  empty: 'bg-red-100 border-red-300 text-red-700',
  critical: 'bg-red-50 border-red-200 text-red-600',
  warning: 'bg-amber-50 border-amber-200 text-amber-700',
};

export default function Dashboard({ token, user }) {
  const [medications, setMedications] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [todayTracker, setTodayTracker] = useState({ medications: [], water: 0, lunch: false });
  const [refillAlerts, setRefillAlerts] = useState([]);
  const [countdown, setCountdown] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetchReminders();
    fetchTodayTracker();
    fetchRefillAlerts();
  }, []);

  // Countdown timer - updates every 30 seconds
  useEffect(() => {
    const updateCountdown = () => {
      const nextMed = getNextMedication();
      setCountdown(nextMed);
    };
    updateCountdown();
    const interval = setInterval(updateCountdown, 30000);
    return () => clearInterval(interval);
  }, [medications]);

  const fetchReminders = async () => {
    try {
      const response = await axios.get(`${API}/reminders`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setMedications(response.data.medications || []);
      setAppointments(response.data.appointments || []);
    } catch (error) {
      console.error('Error fetching reminders:', error);
    }
  };

  const fetchTodayTracker = async () => {
    try {
      const response = await axios.get(`${API}/tracker/today`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setTodayTracker(response.data);
    } catch (error) {
      console.error('Error fetching today tracker:', error);
    }
  };

  const fetchRefillAlerts = async () => {
    try {
      const response = await axios.get(`${API}/medications/refills`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRefillAlerts(response.data.filter(r => r.urgency === 'empty' || r.urgency === 'critical' || r.urgency === 'warning'));
    } catch (error) {
      console.error('Error fetching refill alerts:', error);
    }
  };

  const getNextMedication = () => {
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    let nearest = null;
    let nearestDiff = Infinity;

    medications.forEach((med) => {
      med.times.forEach((time) => {
        const [hour, minute] = time.split(':').map(Number);
        const medMinutes = hour * 60 + (minute || 0);
        const diff = medMinutes - currentMinutes;

        if (diff > 0 && diff < nearestDiff) {
          nearestDiff = diff;
          nearest = {
            name: med.name,
            dosage: med.dosage,
            time: time,
            hoursLeft: Math.floor(diff / 60),
            minutesLeft: diff % 60,
          };
        }
      });
    });

    return nearest;
  };

  const getUpcomingMedications = () => {
    const currentHour = new Date().getHours();
    return medications.filter((med) => {
      return med.times.some((time) => {
        const [hour] = time.split(':').map(Number);
        return hour >= currentHour;
      });
    }).slice(0, 3);
  };

  const upcomingMeds = getUpcomingMedications();

  // Calculate progress values
  const waterGoal = 8;
  const waterProgress = Math.min((todayTracker.water / waterGoal) * 100, 100);
  const totalMeds = medications.length;
  const trackedMeds = todayTracker.medications?.length || 0;
  const medProgress = totalMeds > 0 ? Math.min((trackedMeds / totalMeds) * 100, 100) : 0;
  const lunchProgress = todayTracker.lunch ? 100 : 0;

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <div className="mb-8">
        <h1 className="text-4xl md:text-5xl font-bold font-lexend mb-2">Hello, {user?.name}!</h1>
        <p className="text-xl text-muted">Here's your health summary for today</p>
      </div>

      {/* Next Medication Countdown */}
      <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-5 mb-6" data-testid="card-countdown">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Timer className="w-6 h-6 text-primary" />
          </div>
          {countdown ? (
            <div className="flex-1">
              <p className="text-sm text-muted font-medium mb-1">Next Medication</p>
              <div className="flex items-baseline gap-3 flex-wrap">
                <span className="text-2xl font-bold font-lexend text-primary">
                  {countdown.hoursLeft > 0 && `${countdown.hoursLeft}h `}{countdown.minutesLeft}m
                </span>
                <span className="text-lg font-semibold">{countdown.name}</span>
                <span className="text-base text-muted">{countdown.dosage} at {countdown.time}</span>
              </div>
            </div>
          ) : (
            <div className="flex-1">
              <p className="text-lg font-semibold font-lexend">All done for today! 🎉</p>
              <p className="text-sm text-muted">No more medications remaining</p>
            </div>
          )}
        </div>
      </div>

      {/* Refill Alerts + Today's Progress side by side */}
      <div className="flex flex-col md:flex-row gap-6 mb-8">
        {/* Refill Alerts - Left Side */}
        {refillAlerts.length > 0 && (
          <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl shadow-sm p-5 flex-1" data-testid="card-refill-alerts">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <h2 className="text-xl font-semibold font-lexend text-amber-800">Refill Reminders</h2>
            </div>
            <div className="space-y-3">
              {refillAlerts.map((med) => (
                <div
                  key={med.id}
                  className={`flex items-center justify-between p-3 rounded-xl border ${URGENCY_COLORS[med.urgency] || ''}`}
                >
                  <div className="flex items-center gap-3">
                    <Package className="w-5 h-5" />
                    <div>
                      <p className="font-semibold">{med.name}</p>
                      <p className="text-sm opacity-80">
                        {med.quantity} pill{med.quantity !== 1 ? 's' : ''} left
                        {med.days_left > 0 ? ` · ~${med.days_left} day${med.days_left !== 1 ? 's' : ''}` : ' · Empty'}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate('/medications')}
                    className="rounded-full text-sm font-semibold"
                  >
                    Manage
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Today's Progress - Right Side, Animated Rings */}
        <div className="bg-white border-2 border-border rounded-2xl shadow-sm p-5 md:w-72 flex-shrink-0" data-testid="card-daily-progress">
          <h2 className="text-lg font-semibold font-lexend mb-4">Today's Progress</h2>
          <div className="flex flex-col gap-5 items-center">
            <ProgressRing
              progress={waterProgress}
              size={76}
              strokeWidth={6}
              color="hsl(45, 90%, 55%)"
              label="Glasses of Water"
              value={`${todayTracker.water}/${waterGoal}`}
              icon={Droplet}
            />
            <ProgressRing
              progress={medProgress}
              size={76}
              strokeWidth={6}
              color="hsl(150, 30%, 40%)"
              label="Medications Tracked"
              value={`${trackedMeds}/${totalMeds}`}
              icon={Pill}
            />
            <ProgressRing
              progress={lunchProgress}
              size={76}
              strokeWidth={6}
              color="hsl(10, 70%, 55%)"
              label="Lunch Eaten"
              value={todayTracker.lunch ? '✓' : '✗'}
              icon={Calendar}
            />
          </div>

          <Button
            data-testid="btn-update-tracker"
            onClick={() => navigate('/tracker')}
            className="w-full mt-4 rounded-full font-bold text-base h-11"
          >
            Update Daily Tracker
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
        <div className="bg-white border-2 border-border rounded-2xl shadow-sm hover:border-primary/50 transition-colors p-6" data-testid="card-upcoming-meds">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <Pill className="w-6 h-6 text-primary" />
            </div>
            <h2 className="text-2xl font-semibold font-lexend">Upcoming Medications</h2>
          </div>

          {upcomingMeds.length === 0 ? (
            <p className="text-lg text-muted">No upcoming medications for today</p>
          ) : (
            <div className="space-y-3">
              {upcomingMeds.map((med) => (
                <div key={med.id} className="flex items-start gap-3 p-3 bg-accent/10 rounded-xl" data-testid={`med-item-${med.id}`}>
                  <Clock className="w-5 h-5 text-accent mt-1" />
                  <div>
                    <p className="text-lg font-semibold">{med.name}</p>
                    <p className="text-base text-muted">{med.dosage} - {med.times.join(', ')}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <Button
            data-testid="btn-view-all-meds"
            onClick={() => navigate('/medications')}
            className="w-full mt-4 rounded-full font-bold text-lg h-12"
            variant="outline"
          >
            View All Medications
          </Button>
        </div>

        <div className="bg-white border-2 border-border rounded-2xl shadow-sm hover:border-primary/50 transition-colors p-6" data-testid="card-appointments">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-full bg-secondary/10 flex items-center justify-center">
              <Calendar className="w-6 h-6 text-secondary" />
            </div>
            <h2 className="text-2xl font-semibold font-lexend">Appointments</h2>
          </div>

          {appointments.length === 0 ? (
            <p className="text-lg text-muted">No upcoming appointments</p>
          ) : (
            <div className="space-y-3">
              {appointments.slice(0, 2).map((appt) => (
                <div key={appt.id} className="p-3 bg-secondary/10 rounded-xl" data-testid={`appt-item-${appt.id}`}>
                  <p className="text-lg font-semibold">Dr. {appt.doctor_name}</p>
                  <p className="text-base text-muted">{appt.date} at {appt.time}</p>
                  {appt.reason && <p className="text-base text-muted italic">{appt.reason}</p>}
                </div>
              ))}
            </div>
          )}

          <Button
            data-testid="btn-manage-appointments"
            onClick={() => navigate('/doctor')}
            className="w-full mt-4 rounded-full font-bold text-lg h-12"
            variant="outline"
          >
            Manage Appointments
          </Button>
        </div>
      </div>

    </div>
  );
}