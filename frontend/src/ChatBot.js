import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, X, Mic, Send, Globe } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000';

const ChatBot = ({ token }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [lang, setLang] = useState("en"); // "en" or "hi"
  const [messages, setMessages] = useState([
    {
      text: "Namaste! I'm your health assistant. Try saying:\n- 'Mene Dolo kha li'\n- 'I took Paracetamol'\n- 'I drank 3 glasses of water'\n- 'I had lunch'",
      sender: "bot",
    },
  ]);
  const [input, setInput] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const toggleLang = () => {
    const newLang = lang === "en" ? "hi" : "en";
    setLang(newLang);
  };

  const startListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setMessages((prev) => [
        ...prev,
        { text: "Voice not supported in this browser. Please use Chrome.", sender: "bot" },
      ]);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = lang === "hi" ? "hi-IN" : "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
      handleSend(transcript);
    };

    recognition.onend = () => setIsListening(false);

    recognition.onerror = (event) => {
      console.error("Speech error:", event.error);
      setIsListening(false);
      setMessages((prev) => [
        ...prev,
        { text: "Could not hear you. Please try again.", sender: "bot" },
      ]);
    };

    recognition.start();
  };

  const handleSend = async (textToSend) => {
    const message = textToSend || input;
    if (!message.trim() || isSending) return;

    setMessages((prev) => [...prev, { text: message, sender: "user" }]);
    setInput("");
    setIsSending(true);

    try {
      const authToken = token || localStorage.getItem("token");
      const response = await fetch(`${BACKEND_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ message, language: lang }),
      });

      const data = await response.json();

      let botText = data.response;
      if (data.action === "medication_taken") {
        botText = `✅ ${data.response}`;
      } else if (data.action === "medication_missed") {
        botText = `❌ ${data.response}`;
      } else if (data.action === "water_tracked") {
        botText = `💧 ${data.response}`;
      } else if (data.action === "lunch_tracked") {
        botText = `🍽️ ${data.response}`;
      } else if (data.action === "lunch_missed") {
        botText = `🚫 ${data.response}`;
      } else if (data.action === "water_missed") {
        botText = `💧❌ ${data.response}`;
      } else if (data.action === "medication_logged") {
        botText = `📝 ${data.response}`;
      }

      setMessages((prev) => [...prev, { text: botText, sender: "bot" }]);
    } catch (error) {
      console.error("Chat Error:", error);
      setMessages((prev) => [
        ...prev,
        { text: "Could not connect to server. Make sure the backend is running.", sender: "bot" },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        style={styles.fab}
        title="Open Health Assistant"
      >
        {/* Chatbox-style SVG icon: 3D box with speech bubble */}
        <svg width="44" height="44" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          {/* Speech bubble on top */}
          <path d="M18 8 H42 Q46 8 46 12 V22 Q46 26 42 26 H36 L32 31 L28 26 H22 Q18 26 18 22 V12 Q18 8 22 8 Z" fill="white" opacity="0.95" />
          {/* Three dots inside bubble */}
          <circle cx="26" cy="17" r="2.2" fill="#F97316" />
          <circle cx="32" cy="17" r="2.2" fill="#F97316" />
          <circle cx="38" cy="17" r="2.2" fill="#F97316" />
          {/* 3D Box - front face */}
          <path d="M14 30 L32 40 L50 30 L50 50 L32 60 L14 50 Z" fill="white" opacity="0.3" />
          {/* 3D Box - top face */}
          <path d="M14 30 L32 20 L50 30 L32 40 Z" fill="white" opacity="0.5" />
          {/* 3D Box - left face */}
          <path d="M14 30 L32 40 L32 60 L14 50 Z" fill="white" opacity="0.35" />
          {/* 3D Box - right face */}
          <path d="M50 30 L32 40 L32 60 L50 50 Z" fill="white" opacity="0.2" />
        </svg>
      </button>
    );
  }

  return (
    <div style={styles.overlay}>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <span style={styles.headerTitle}>Health Assistant</span>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              onClick={toggleLang}
              style={styles.langBtn}
              title={lang === "en" ? "Switch to Hindi" : "Switch to English"}
            >
              <Globe size={14} color="#fff" />
              <span style={{ fontSize: "12px", fontWeight: "700", color: "#fff" }}>
                {lang === "en" ? "EN" : "HI"}
              </span>
            </button>
            <button onClick={() => setIsOpen(false)} style={styles.closeBtn}>
              <X size={20} color="#fff" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div style={styles.chatWindow}>
          {messages.map((msg, idx) => (
            <div
              key={idx}
              style={{
                ...styles.msgRow,
                justifyContent: msg.sender === "user" ? "flex-end" : "flex-start",
              }}
            >
              <div style={msg.sender === "user" ? styles.userMsg : styles.botMsg}>
                {msg.text}
              </div>
            </div>
          ))}
          {isSending && (
            <div style={{ ...styles.msgRow, justifyContent: "flex-start" }}>
              <div style={styles.botMsg}>Thinking...</div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div style={styles.inputArea}>
          <button
            onClick={startListening}
            disabled={isListening}
            style={{
              ...styles.micBtn,
              background: isListening ? "hsl(0, 70%, 60%)" : "hsl(10, 70%, 55%)",
            }}
            title={isListening ? "Listening..." : `Click to speak (${lang === "en" ? "English" : "Hindi"})`}
          >
            <Mic size={18} color="#fff" />
          </button>

          <input
            style={styles.input}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder={isListening ? "Listening..." : lang === "en" ? "Type or speak..." : "बोलें या टाइप करें..."}
            disabled={isSending}
          />

          <button
            onClick={() => handleSend()}
            disabled={isSending || !input.trim()}
            style={{
              ...styles.sendBtn,
              opacity: isSending || !input.trim() ? 0.5 : 1,
            }}
          >
            <Send size={18} color="#fff" />
          </button>
        </div>
      </div>
    </div>
  );
};

const styles = {
  fab: {
    position: "fixed",
    bottom: "100px",
    right: "24px",
    zIndex: 10001,
    width: "80px",
    height: "80px",
    borderRadius: "50%",
    background: "linear-gradient(135deg, #F97316, #EA580C)",
    border: "none",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 8px 30px rgba(249, 115, 22, 0.5), 0 4px 12px rgba(0,0,0,0.15)",
    cursor: "pointer",
    transition: "all 0.3s ease",
    animation: "fabPulse 2s infinite",
  },
  overlay: {
    position: "fixed",
    bottom: "100px",
    right: "24px",
    zIndex: 10001,
  },
  container: {
    width: "380px",
    maxHeight: "520px",
    borderRadius: "16px",
    overflow: "hidden",
    boxShadow: "0 12px 40px rgba(0,0,0,0.2)",
    fontFamily: "'Mulish', Arial, sans-serif",
    display: "flex",
    flexDirection: "column",
    background: "#fff",
    border: "2px solid hsl(220, 20%, 85%)",
  },
  header: {
    background: "hsl(10, 70%, 55%)",
    color: "#fff",
    padding: "14px 18px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    fontWeight: "700",
    fontSize: "16px",
    fontFamily: "'Lexend', sans-serif",
  },
  langBtn: {
    background: "rgba(255,255,255,0.2)",
    border: "1.5px solid rgba(255,255,255,0.5)",
    borderRadius: "14px",
    padding: "4px 10px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "4px",
  },
  closeBtn: {
    background: "none",
    border: "none",
    cursor: "pointer",
    padding: "4px",
    display: "flex",
    alignItems: "center",
    borderRadius: "50%",
  },
  chatWindow: {
    height: "340px",
    overflowY: "auto",
    padding: "14px",
    background: "hsl(40, 20%, 97%)",
  },
  msgRow: {
    display: "flex",
    marginBottom: "8px",
  },
  userMsg: {
    background: "hsl(10, 70%, 55%)",
    color: "#fff",
    padding: "10px 14px",
    borderRadius: "14px 14px 0 14px",
    maxWidth: "80%",
    wordWrap: "break-word",
    fontSize: "14px",
    lineHeight: "1.5",
    whiteSpace: "pre-line",
  },
  botMsg: {
    background: "#fff",
    color: "hsl(220, 40%, 15%)",
    padding: "10px 14px",
    borderRadius: "14px 14px 14px 0",
    maxWidth: "80%",
    wordWrap: "break-word",
    fontSize: "14px",
    lineHeight: "1.5",
    border: "1px solid hsl(220, 20%, 85%)",
    whiteSpace: "pre-line",
  },
  inputArea: {
    display: "flex",
    padding: "10px",
    borderTop: "1px solid hsl(220, 20%, 85%)",
    background: "#fff",
    gap: "8px",
    alignItems: "center",
  },
  micBtn: {
    border: "none",
    borderRadius: "50%",
    width: "38px",
    height: "38px",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  input: {
    flex: 1,
    padding: "10px 14px",
    borderRadius: "20px",
    border: "1.5px solid hsl(220, 20%, 85%)",
    outline: "none",
    fontSize: "14px",
    fontFamily: "'Mulish', Arial, sans-serif",
  },
  sendBtn: {
    border: "none",
    borderRadius: "50%",
    width: "38px",
    height: "38px",
    background: "hsl(150, 30%, 40%)",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
};

export default ChatBot;
