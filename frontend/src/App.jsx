import { useState, useEffect, useRef } from 'react';
import './App.css';

// Helper function to format timestamp for chat bubbles
function formatTimestamp(timestamp) {
  const date = new Date(timestamp);
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? 'pm' : 'am';
  const formattedHours = hours % 12 || 12; // convert to 12-hour format
  const formattedMinutes = minutes < 10 ? '0' + minutes : minutes;
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  let formattedDate = '';
  if (date.toDateString() === today.toDateString()) {
    formattedDate = ''; // Don't show the date for today
  } else if (date.toDateString() === yesterday.toDateString()) {
    formattedDate = 'Yesterday, ';
  } else {
    formattedDate = `${date.toLocaleDateString()}, `;
  }

  return `${formattedDate}${formattedHours}:${formattedMinutes} ${ampm}`;
}

function App() {
  // App State
  const [isConnected, setIsConnected] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [chatHistory, setChatHistory] = useState([]);
  const [instruction, setInstruction] = useState("Tap mic to start conversation");
  
  // Refs for background values that shouldn't trigger re-renders
  const secretAiTextRef = useRef("...");
  const wsRef = useRef(null);
  const recognitionRef = useRef(null);
  const startTimeRef = useRef(0);
  const sessionActiveRef = useRef(false);
  const isWaitingForAiRef = useRef(false);
  const chatEndRef = useRef(null);

  // Auto-scroll to the bottom of the chat when new messages arrive
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  // Safe wrapper to start the microphone
  const startListening = () => {
    if (sessionActiveRef.current && !isWaitingForAiRef.current) {
      try {
        recognitionRef.current?.start();
        setIsRecording(true);
        setInstruction("Listening... speak naturally.");
      } catch (e) {
        console.log("Mic start safely ignored.");
      }
    }
  };

  useEffect(() => {
    // Connect to the Python FastAPI WebSocket
    wsRef.current = new WebSocket("ws://localhost:8000/ws/voice");
    
    wsRef.current.onopen = () => setIsConnected(true);
    wsRef.current.onerror = () => setIsConnected(false);
    wsRef.current.onclose = () => setIsConnected(false);

    wsRef.current.onmessage = async (event) => {
      if (typeof event.data === "string") {
        const data = JSON.parse(event.data);
        if (data.type === "text") {
            // Save the AI text secretly and strip out the [SLOW] tag
            secretAiTextRef.current = data.content.replace("[SLOW]", "").trim(); 
        }
      } 
      else if (event.data instanceof Blob) {
        const timestamp = Date.now();
        
        // Add AI message to the chat history
        setChatHistory(prev => [...prev, { role: 'ai', text: secretAiTextRef.current, timestamp }]);
        
        const audioUrl = URL.createObjectURL(event.data);
        const audio = new Audio(audioUrl);
        
        // When AI finishes speaking, unlock and listen again
        audio.onended = () => {
            isWaitingForAiRef.current = false;
            startListening(); 
        };
        
        audio.play();
      }
    };

    // Initialize Speech Recognition
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.lang = 'en-IN'; 
      recognitionRef.current.continuous = false; 

      recognitionRef.current.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        const timestamp = Date.now();
        
        // Add User message to the chat history
        setChatHistory(prev => [...prev, { role: 'user', text: transcript, timestamp }]);
        
        isWaitingForAiRef.current = true;
        setIsRecording(false);
        setInstruction("Analyzing your voice...");
        
        startTimeRef.current = performance.now();
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(transcript);
        }
      };

      recognitionRef.current.onend = () => {
          setIsRecording(false);
          // Safety net: if session is still active and AI isn't talking, turn mic back on
          if (sessionActiveRef.current && !isWaitingForAiRef.current) {
              startListening();
          }
      };

      recognitionRef.current.onerror = (event) => {
          if (event.error === 'no-speech' && sessionActiveRef.current && !isWaitingForAiRef.current) {
              startListening();
          }
      };
    }

    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const toggleSession = () => {
    if (!sessionActiveRef.current) {
      // START SESSION
      sessionActiveRef.current = true;
      setSessionActive(true);
      isWaitingForAiRef.current = false; 
      secretAiTextRef.current = "...";
      startListening();
    } else {
      // END SESSION
      sessionActiveRef.current = false;
      setSessionActive(false);
      isWaitingForAiRef.current = false;
      setIsRecording(false);
      setInstruction("Session Ended. Tap to Start");
      recognitionRef.current?.stop();
    }
  };

  const triggerWellnessModule = (type) => {
    if (!sessionActiveRef.current) {
      sessionActiveRef.current = true;
      setSessionActive(true);
    }
    
    // Lock the mic during wellness module
    isWaitingForAiRef.current = true;
    recognitionRef.current?.stop();
    setIsRecording(false);

    let hiddenPrompt = "";
    if (type === "meditation") {
      hiddenPrompt = "Start your response with [SLOW]. Lead a short guided meditation. Use very short, simple, calming sentences. Example: '[SLOW] Close your eyes. Relax your shoulders. Take a deep breath in. Let it out.'";
    } else if (type === "affirmations") {
      hiddenPrompt = "Start your response with [SLOW]. Give me three positive affirmations. Keep them very short and clear.";
    } else if (type === "breathing") {
      hiddenPrompt = "Start your response with [SLOW]. You MUST reply with this exact script: 'Let us do a box breathing exercise together. Take a deep breath in. One. Two. Three. Four. Now hold it. One. Two. Three. Four. And exhale slowly. One. Two. Three. Four. You are doing great. Let us relax.'";
    }

    // Add explicit system action to history
    setChatHistory(prev => [...prev, { role: 'user', text: `[ Started ${type} session ]`, timestamp: Date.now() }]);
    setInstruction(`Initiating ${type}...`);
    
    startTimeRef.current = performance.now();
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(hiddenPrompt);
    }
  };

  return (
    <div className="mobile-view-container">
      <header className="app-header">
        <h1>Murf Wellness</h1>
        <div className={`status-container ${isConnected ? 'connected' : 'disconnected'}`}>
            <div className={`status-dot ${isConnected ? 'connected' : 'disconnected'}`}></div>
            <p>{isConnected ? "Connected to Backend" : "Disconnected"}</p>
        </div>
      </header>
      
      <div className="hero-section">
          <h2>A Moment for You.</h2>
          <p className="subtitle">Welcome back to your sanctuary. Murf Wellness is here to listen, guide, and help you find your center.</p>
          
          <div className="main-mic-area" onClick={toggleSession}>
              <button 
                className={`main-mic-btn ${isRecording ? 'listening' : ''} ${sessionActive && isWaitingForAiRef.current ? 'thinking' : ''}`} 
              >
                🎤
              </button>
              <p className="mic-text">TAP TO START CONVERSATION</p>
          </div>
      </div>

      <div className="wellness-modules-area">
          <h3>Quick Sessions (Rituals)</h3>
          <div className="card-row">
            <div className="module-card meditation-card" onClick={() => triggerWellnessModule('meditation')}>
                <div className="card-icon">🧘‍♂️</div>
                <h4>Meditation</h4>
                <p>Guided stillness to clear the noise of the day.</p>
            </div>
            <div className="module-card breathing-card" onClick={() => triggerWellnessModule('breathing')}>
                <div className="card-icon">🌬️</div>
                <h4>Breathing</h4>
                <p>Simple techniques to reset your nervous system.</p>
            </div>
            <div className="module-card affirmations-card" onClick={() => triggerWellnessModule('affirmations')}>
                <div className="card-icon">✨</div>
                <h4>Affirmations</h4>
                <p>Positive reminders to nurture your inner strength.</p>
            </div>
          </div>
      </div>

      <div className="chat-history-container">
        {chatHistory.length === 0 ? (
          <div className="empty-state">Your conversation history will appear here...</div>
        ) : (
          chatHistory.map((msg, index) => (
            <div key={index} className={`message-row ${msg.role === 'user' ? 'user-row' : 'ai-row'}`}>
              <div className={`chat-bubble ${msg.role === 'user' ? 'user-bubble' : 'ai-bubble'}`}>
                <p className="bubble-text">{msg.text}</p>
                <p className="bubble-timestamp">{formatTimestamp(msg.timestamp)}</p>
              </div>
            </div>
          ))
        )}
        <div ref={chatEndRef} />
      </div>

      <div className="bottom-dock">
        <p className="dock-instruction">{instruction}</p>
      </div>
    </div>
  );
}

export default App;
