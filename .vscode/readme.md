# AIDE – AI Personal Assistant

AIDE is a personal AI assistant designed to help users manage conversations, tasks, and notes through an interactive interface.

The project combines a Python FastAPI backend, Ollama for locally running AI models, SQLite for data storage, and a responsive HTML, CSS, and JavaScript frontend.

## Current Features

- AI-powered conversational interface
- Streaming AI responses
- Persistent chat history
- Support for locally installed Ollama models
- Task management with due dates
- Personal notes management
- Slash commands for creating tasks and notes
- Voice input support
- Responsive user interface

## Tech Stack

- **Frontend:** HTML, CSS, JavaScript
- **Backend:** Python, FastAPI
- **AI Integration:** Ollama
- **Database:** SQLite
- **Development Environment:** Visual Studio Code

## Project Structure

```text
aide/
├── backend/
│   ├── app.py
│   ├── database.py
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
├── .vscode/
├── .env.example
├── .gitignore
└── README.md
```

## Getting Started

### 1. Install Ollama

Download Ollama from https://ollama.com.

Pull an AI model:

```bash
ollama pull llama3.2
```

### 2. Set Up the Backend

```bash
cd backend

python -m venv venv

venv\Scripts\activate

pip install -r requirements.txt
```

### 3. Configure Environment Variables

Create a `.env` file using `.env.example` as a template.

### 4. Run the Application

```bash
uvicorn app:app --reload
```

Open your browser:

http://127.0.0.1:8000

## Future Improvements

AIDE is an ongoing project. More features, improvements, and integrations will be introduced in future updates.

Planned improvements may include:

- Enhanced AI capabilities
- Improved user interface and experience
- Document upload and AI-powered document analysis
- Web search integration
- User authentication
- Additional productivity tools
- External API integrations
- Performance and reliability improvements

## Project Status

**Currently under development.**

This is an evolving project, and its functionality and features may change as development continues.

## Author

**Jawad Ahmad Awan**

GitHub: https://github.com/jawad-ipynb

---

*More updates and improvements coming soon!*