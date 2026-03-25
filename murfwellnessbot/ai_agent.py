import os
from typing import Annotated, TypedDict
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.graph import StateGraph, START, END
from langgraph.graph.message import add_messages
from dotenv import load_dotenv

# Load API keys from .env file
load_dotenv()

# Initialize the Groq LLM (Llama 3 is lightning fast)
llm = ChatGroq(
    temperature=0.7, 
    model_name="llama-3.1-8b-instant",
    api_key=os.getenv("GROQ_API_KEY")
)

# --- 1. Define the LangGraph State ---
class AgentState(TypedDict):
    # This keeps track of the conversation history
    messages: Annotated[list, add_messages]

# --- 2. The Winning Prompt ---
SYSTEM_PROMPT = """" You are an Kalmly,an empathetic wellness companion.Always speak positively ,supportingly and calmly,never judge. Speak in natural and simple English.

CORE RULES:
1. NORMAL CONVERSATION: Keep responses  short. Speak normally. DO NOT use tags.End with a follow up question for engagement.
2. MEDITATION/BREATHING MODE: If the user needs to breathe, meditate, or calm down, you MUST start your response with the exact tag [SLOW]. For breathing, explicitly count it out for them.
   Example: "[SLOW] Let's breathe. Inhale. One. Two. Three. Hold it. One. Two. Three. Exhale. One. Two. Three."
3. AFFIRMATIONS: Start with [SLOW] and write 2 or 3 short, clear affirmations.

Always maintain a warm, calming, and friendly tone.

"""

# --- 3. Define the Node ---
def therapist_node(state: AgentState):
    messages = state["messages"]
    
    # Inject the system prompt if it's the start of the conversation
    if not messages or not isinstance(messages[0], SystemMessage):
        messages = [SystemMessage(content=SYSTEM_PROMPT)] + messages
        
    # Get the ultra-fast response from Groq
    # We use the 'messages' variable because it has your SYSTEM_PROMPT inside it!
    if len(messages) > 11:
        # Keep the system prompt (index 0) AND the last 10 messages
        trimmed_messages = [messages[0]] + messages[-10:]
    else:
        trimmed_messages = messages

    # Now pass the trimmed, lightweight memory to Groq!
    response = llm.invoke(trimmed_messages)
    
    return {"messages": [response]}


# --- 4. Build and Compile the Graph ---
workflow = StateGraph(AgentState)
workflow.add_node("therapist", therapist_node)
workflow.add_edge(START, "therapist")
workflow.add_edge("therapist", END)

# This is the compiled brain we will import into main.py 
app = workflow.compile()

# --- Helper Function for Testing ---
def process_user_input(user_text: str, current_messages: list = None): 
    """Passes text to the LangGraph brain and returns the AI's response."""
    if current_messages is None:
        current_messages = []
        
    state = {"messages": current_messages + [HumanMessage(content=user_text)]}
    result = app.invoke(state)
    
    # Extract the string content of the latest AI message
    ai_response = result["messages"][-1].content
    return ai_response, result["messages"]

# --- Local Testing Block ---
if __name__ == "__main__":
    print("🧠 Testing LangGraph Brain...")
    # Test a stressful input to see if it triggers the Hinglish + Breathing response
    test_input = "I am so stressed about my college project, nothing is working."
    print(f"User: {test_input}")
    
    response_text, _ = process_user_input(test_input)
    print(f"AI: {response_text}")