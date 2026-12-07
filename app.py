"""AI Personal Assistant - FastAPI backend that talks to a local Ollama server."""
import json
import os
from datetime import datetime
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import database as db

load_dotenv()
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434").rstrip("/")
DEFAULT_MODEL = os.getenv("DEFAULT_MODEL", "llama3.2")
ASSISTANT_NAME = os.getenv("ASSISTANT_NAME", "Aide")
FRONTEND_DIR = Path(__file__).parent.parent / "frontend"

app = FastAPI(title="AI Personal Assistant")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
db.init()


# ---------- helpers ----------
def build_system_prompt() -> str:
    """Give the model the current time plus the user's open tasks and recent notes."""
    now = datetime.now().strftime("%A, %d %B %Y, %H:%M")
    open_tasks = [t for t in db.list_tasks() if not t["done"]][:15]
    notes = db.list_notes()[:10]
    tasks_txt = "\n".join(f"- {t['text']}" + (f" (due {t['due']})" if t["due"] else "") for t in open_tasks) or "none"
    notes_txt = "\n".join(f"- {n['text']}" for n in notes) or "none"
    return (
        f"You are {ASSISTANT_NAME}, a friendly, concise personal assistant. "
        "Help with planning, writing, research, learning and daily organisation. "
        "Be practical, ask a short clarifying question only when really needed, and use "
        "Markdown (lists, code blocks) when it helps. If the user wants to save a task or "
        "note, tell them to type /task <text> or /note <text>.\n\n"
        f"Current date and time: {now}\n\n"
        f"User's open tasks:\n{tasks_txt}\n\n"
        f"User's saved notes:\n{notes_txt}"
    )


# ---------- models ----------
@app.get("/api/models")
async def models():
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            r = await client.get(f"{OLLAMA_URL}/api/tags")
            r.raise_for_status()
            names = [m["name"] for m in r.json().get("models", [])]
        return {"online": True, "models": names, "default": DEFAULT_MODEL}
    except Exception:
        return {"online": False, "models": [], "default": DEFAULT_MODEL}


# ---------- chats ----------
class ChatRequest(BaseModel):
    chat_id: int | None = None
    message: str
    model: str | None = None


@app.get("/api/chats")
def chats():
    return db.list_chats()


@app.post("/api/chats")
def new_chat():
    return {"id": db.create_chat()}


@app.delete("/api/chats/{chat_id}")
def remove_chat(chat_id: int):
    db.delete_chat(chat_id)
    return {"ok": True}


@app.get("/api/chats/{chat_id}/messages")
def chat_messages(chat_id: int):
    if not db.chat_exists(chat_id):
        raise HTTPException(404, "Chat not found")
    return db.get_messages(chat_id)


@app.post("/api/chat")
async def chat(req: ChatRequest):
    text = req.message.strip()
    if not text:
        raise HTTPException(400, "Message is empty")

    chat_id = req.chat_id
    if chat_id is None or not db.chat_exists(chat_id):
        chat_id = db.create_chat()
    if not db.get_messages(chat_id):
        db.rename_chat(chat_id, text[:40] + ("…" if len(text) > 40 else ""))
    db.add_message(chat_id, "user", text)

    history = db.get_messages(chat_id, limit=20)
    payload = {
        "model": req.model or DEFAULT_MODEL,
        "messages": [{"role": "system", "content": build_system_prompt()}] + history,
        "stream": True,
        "keep_alive": "30m",  # keep the model in memory so later replies are fast
    }

    async def stream():
        full, failed = "", False
        try:
            async with httpx.AsyncClient(timeout=None) as client:
                async with client.stream("POST", f"{OLLAMA_URL}/api/chat", json=payload) as r:
                    if r.status_code != 200:
                        body = (await r.aread()).decode(errors="ignore")
                        failed = True
                        yield f"Ollama error ({r.status_code}): {body}"
                        return
                    async for line in r.aiter_lines():
                        if not line:
                            continue
                        data = json.loads(line)
                        if data.get("error"):
                            failed = True
                            yield f"Ollama error: {data['error']}"
                            return
                        piece = data.get("message", {}).get("content", "")
                        if piece:
                            full += piece
                            yield piece
            if not full and not failed:
                failed = True
                yield "The model returned no answer. Try again, or pick a different model."
        except httpx.ConnectError:
            failed = True
            yield "Can't reach Ollama. Start it with `ollama serve` and try again."
        finally:
            if full and not failed:
                db.add_message(chat_id, "assistant", full)

    return StreamingResponse(
        stream(),
        media_type="text/plain; charset=utf-8",
        headers={
            "X-Chat-Id": str(chat_id),
            "Access-Control-Expose-Headers": "X-Chat-Id",
            "X-Content-Type-Options": "nosniff",  # stops Chrome buffering the stream
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ---------- tasks ----------
class TaskIn(BaseModel):
    text: str
    due: str | None = None


@app.get("/api/tasks")
def tasks():
    return db.list_tasks()


@app.post("/api/tasks")
def create_task(t: TaskIn):
    if not t.text.strip():
        raise HTTPException(400, "Task is empty")
    return {"id": db.add_task(t.text.strip(), t.due)}


@app.post("/api/tasks/{task_id}/toggle")
def toggle(task_id: int):
    db.toggle_task(task_id)
    return {"ok": True}


@app.delete("/api/tasks/{task_id}")
def remove_task(task_id: int):
    db.delete_task(task_id)
    return {"ok": True}


# ---------- notes ----------
class NoteIn(BaseModel):
    text: str


@app.get("/api/notes")
def notes():
    return db.list_notes()


@app.post("/api/notes")
def create_note(n: NoteIn):
    if not n.text.strip():
        raise HTTPException(400, "Note is empty")
    return {"id": db.add_note(n.text.strip())}


@app.delete("/api/notes/{note_id}")
def remove_note(note_id: int):
    db.delete_note(note_id)
    return {"ok": True}


# ---------- frontend ----------
@app.get("/")
def index():
    return FileResponse(FRONTEND_DIR / "index.html")


app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")