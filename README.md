# Aide – AI Personal Assistant

A full-stack personal assistant that runs 100% on your computer.
**Python (FastAPI) backend + Ollama (free, local AI) + plain HTML/CSS/JS frontend + SQLite.**

## Features
- Streaming chat with saved conversation history
- Pick any model you have installed in Ollama
- Tasks (with due dates) and notes – the assistant sees them, so it can plan your day
- Slash commands in chat: `/task buy milk`, `/note wifi password is ...`
- Voice input (Chrome / Edge)
- Responsive layout (desktop and mobile)

## 1. Install Ollama and a model
1. Download Ollama from https://ollama.com and install it.
2. In a terminal, pull a model (small and fast is fine to start):
   ```bash
   ollama pull llama3.2
   ```
3. Make sure Ollama is running (`ollama serve`, or the desktop app).

## 2. Set up the project in VS Code
Open the `ai-assistant` folder in VS Code, then open a terminal (Ctrl + `):

```bash
cd backend

# create a virtual environment
python -m venv venv

# activate it
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS / Linux

pip install -r requirements.txt

# optional settings
copy ..\.env.example .env      # Windows   (macOS/Linux: cp ../.env.example .env)
```

## 3. Run
```bash
uvicorn app:app --reload
```
Open http://127.0.0.1:8000 in your browser.

Tip: in VS Code press Ctrl+Shift+P → "Python: Select Interpreter" and choose the `venv` one.

## Project structure
```
ai-assistant/
├── backend/
│   ├── app.py            # API routes + Ollama streaming
│   ├── database.py       # SQLite (chats, messages, tasks, notes)
│   ├── requirements.txt
│   └── assistant.db      # created automatically on first run
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── .vscode/              # one-click run/debug config
├── .env.example
└── README.md
```

## API overview
| Method | Route | Purpose |
|---|---|---|
| GET | `/api/models` | Ollama status and installed models |
| GET/POST | `/api/chats` | List / create chats |
| GET | `/api/chats/{id}/messages` | Chat history |
| POST | `/api/chat` | Send a message (streamed reply) |
| GET/POST/DELETE | `/api/tasks`, `/api/notes` | Manage tasks and notes |

Interactive docs: http://127.0.0.1:8000/docs

## Troubleshooting
- **"Ollama is offline"** – start it with `ollama serve`, and check `OLLAMA_URL` in `backend/.env`.
- **Model not found** – run `ollama pull <model>`; it will then appear in the dropdown.
- **Slow replies** – use a smaller model (`llama3.2:1b`, `qwen2.5:1.5b`).

## Ideas to extend
Web search tool, calendar/email integration, document Q&A (RAG), user login, text-to-speech.
