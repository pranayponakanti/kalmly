import os
import json
import base64
import logging
import websockets
from dotenv import load_dotenv

load_dotenv()

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

MURF_API_KEY = os.getenv("MURF_API_KEY")

async def generate_murf_voice(text_input):
    if not MURF_API_KEY:
        logger.error("MURF_API_KEY is missing!")
        return None
    
    if"[SLOW]" in text_input:
        final_text = text_input.replace("[SLOW]","").strip()
        
    else:
        final_text = text_input

    # Scrub out literal "\n", actual newlines, and AI asterisks (*)
    final_text = final_text.replace("\\n", " ").replace("\n", " ").replace("*", "").strip()
    
       

    # 1. NEW ARCHITECTURE: API Key and settings go directly in the URL
    ws_url = f"wss://global.api.murf.ai/v1/speech/stream-input?api-key={MURF_API_KEY}&model=FALCON&sample_rate=24000&channel_type=MONO&format=MP3"

    try:
        # Note: No 'additional_headers' needed anymore
        async with websockets.connect(ws_url, ping_interval=150, ping_timeout=30) as websocket:
            logger.info("🟢 Connected to Murf API WebSocket (Falcon Endpoint).")

            # 2. STEP 1: Send the Voice Configuration
            voice_config_msg = {
                "voice_config": {
                    "voiceId": "Tanushree", 
                    "style": "Conversational",
                    "locale": "en-IN",
                    "sampleRate": 24000,
                    "channelType": "MONO",
                    "variation": 3
                    
                    
                }
            }
            await websocket.send(json.dumps(voice_config_msg))

            # 3. STEP 2: Send the Text
            text_msg = {
                "text": final_text,
                "end": True  # Tells the API this is the final sentence
            }
            await websocket.send(json.dumps(text_msg))
            logger.info("Payload sent using new V1 WebSocket protocol.")

            audio_data = b""
            
            # 4. STEP 3: Receive and Decode Base64 Audio
            while True:
                response = await websocket.recv()
                data = json.loads(response)
                
                if "audio" in data:
                    # Decode the Base64 string back into playable audio bytes
                    audio_data += base64.b64decode(data["audio"])
                    
                # Check if this is the final chunk
                if data.get("final", False):
                    logger.info("✅ Audio generation complete.")
                    break
                    
            return audio_data

    except Exception as e:
        logger.error(f"🔴 Murf API Error: {e}")
        return None
    