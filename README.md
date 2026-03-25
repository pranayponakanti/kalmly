# Kalmly: Voice-First AI Wellness Companion

![Kalmly UI Preview] !!
![kalmly ui](https://github.com/user-attachments/assets/0f5aa547-c258-49b2-b157-f36b5bf150c6)


*(Note: Replace this link with a screenshot of your actual UI!)*

## 🧠 The Problem
Mental health and wellness applications today suffer from two major flaws:
1. **Screen Dependency:** Users experiencing anxiety or panic attacks are forced to look at bright screens and type out their feelings.
2. **Robotic Latency:** Traditional Voice AIs optimize for sub-second, instant replies. In a wellness context, an AI that replies in 200 milliseconds feels robotic, anxious, and rushed. 

## 💡 Our Solution
**Kalmly** is a Zero-UI, voice-driven wellness companion powered by LangGraph, Groq, and Murf AI. It allows users to speak naturally, vent their frustrations, or trigger guided meditations completely hands-free. 

### Engineered for Empathy (The 4-Second Pause)
Instead of aggressively cutting latency down to zero using Token-to-Audio streaming, **we intentionally engineered a ~4-second latency gap.** In human psychology, when you tell a therapist something heavy, they don't reply in 0.2 seconds. They pause, take a breath, process the emotion, and *then* speak. By allowing a 4-second processing gap between the Web Speech STT completion and the Murf TTS audio playback, the AI feels remarkably human, giving the user space to breathe and absorb the conversation.



## 🏗️ Architecture & Tech Stack
* **Frontend:** React.js + CSS Variables (Mobile-first, WhatsApp-style dynamic chat UI).
* **Backend:** Python, FastAPI, WebSockets.
* **State & Memory:** LangGraph (Stateful conversational memory management).
* **LLM Engine:** Groq (Llama 3 8B instant) for ultra-fast, intelligent text generation.
* **Voice Engine:** Murf AI (Falcon V1 API) for premium, emotional Text-to-Speech.

## 🛡️ Edge Cases Handled
Building a continuous, bidirectional voice loop in a browser presents massive asynchronous challenges. We handled the following edge cases:

1. **The "Silent Mic" Browser Crash:** Browsers natively kill the `SpeechRecognition` API after a few seconds of silence. We implemented a custom `isWaitingForAi` React Ref with `onend` and `onerror` safety nets to seamlessly restart the microphone in the background without user intervention.
2. **Context Bloat & Memory Leaks:** Uncapped LLM memory crashes WebSockets. We implemented a sliding-window context manager in LangGraph that strictly retains the System Prompt and the last 10 messages, ensuring O(1) token complexity over long sessions.
3. **Falcon SSML Normalization Bug:** Murf's fastest V1 Falcon model aggressively normalizes text, often reading out code characters like `\n` or HTML tags aloud. We built a custom Python Text Scrubber on the backend to strip hidden prompts and markdown before routing to the Murf WebSocket.
4. **Zero-UI Mode Switching:** The AI dynamically switches from conversational mode to "Guided Meditation" mode based purely on conversational intent, injecting specific punctuation pauses (`...`) to force the neural voice to slow its pacing naturally.

## 🚀 Local Setup Instructions

### 1. Backend Setup
```bash
# Clone the repository
git clone [https://github.com/yourusername/kalmly.git](https://github.com/yourusername/kalmly.git)
cd kalmly

# Create a virtual environment
python -m venv venv
source venv/bin/activate  # On Windows use `venv\Scripts\activate`

# Install dependencies
pip install fastapi uvicorn websockets python-dotenv langchain-groq langgraph

# Add your API Keys to a .env file
# GROQ_API_KEY=your_key
# MURF_API_KEY=your_key

# Run the server
python main.py
