import asyncio
import logging
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

from ai_agent import process_user_input
from murf_client import generate_murf_voice

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Murf Wellness AI Voice Gateway",
    description="Real-time WebSocket server bridging Groq STT/LLM with Murf Falcon TTS."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Constraint Management: strictly limits concurrent Murf requests to 2
murf_semaphore = asyncio.Semaphore(2)

@app.get("/")
async def health_check():
    """Simple health check endpoint for deployment monitoring."""
    return {"status": "healthy", "service": "Murf Wellness Gateway"}

@app.websocket("/ws/voice")
async def websocket_endpoint(websocket: WebSocket):
    """
    Main WebSocket endpoint for handling real-time, bi-directional audio and text.
    """
    await websocket.accept()
    logger.info("Client connected to primary WebSocket gateway.")
    
    session_messages = []
    
    try:
        while True:
            user_text = await websocket.receive_text()
            logger.info(f"Received user input. Processing state...")
            
            ai_text, updated_messages = process_user_input(user_text, session_messages)
            session_messages = updated_messages 
            
            await websocket.send_json({"type": "text", "content": ai_text})
            
            logger.info("Requesting voice generation under semaphore constraint.")
            async with murf_semaphore:
                audio_bytes = await generate_murf_voice(ai_text)
                
            if audio_bytes:
                await websocket.send_bytes(audio_bytes)
                logger.info("Audio stream successfully dispatched to client.")
            else:
                logger.error("Audio generation failed to return bytes.")
                await websocket.send_json({"type": "error", "content": "Audio generation failed."})
                
    except WebSocketDisconnect:
        logger.info("Client disconnected normally.")
    except Exception as e:
        logger.error(f"WebSocket session error: {e}")

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)