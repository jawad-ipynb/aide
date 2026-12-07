"""SQLite storage for chats, messages, tasks and notes."""
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).parent / "assistant.db"


def conn():
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys = ON")
    return c


def init():
    with conn() as c:
        c.executescript(
            """
            CREATE TABLE IF NOT EXISTS chats (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL DEFAULT 'New chat',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                text TEXT NOT NULL,
                due TEXT,
                done INTEGER NOT NULL DEFAULT 0,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                text TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            );
            """
        )


# ---------- chats ----------
def list_chats():
    with conn() as c:
        return [dict(r) for r in c.execute("SELECT * FROM chats ORDER BY id DESC")]


def create_chat(title="New chat"):
    with conn() as c:
        cur = c.execute("INSERT INTO chats (title) VALUES (?)", (title,))
        return cur.lastrowid


def rename_chat(chat_id, title):
    with conn() as c:
        c.execute("UPDATE chats SET title=? WHERE id=?", (title, chat_id))


def delete_chat(chat_id):
    with conn() as c:
        c.execute("DELETE FROM chats WHERE id=?", (chat_id,))


def chat_exists(chat_id):
    with conn() as c:
        return c.execute("SELECT 1 FROM chats WHERE id=?", (chat_id,)).fetchone() is not None


def get_messages(chat_id, limit=None):
    with conn() as c:
        rows = c.execute(
            "SELECT role, content FROM messages WHERE chat_id=? ORDER BY id", (chat_id,)
        ).fetchall()
    rows = [dict(r) for r in rows]
    return rows[-limit:] if limit else rows


def add_message(chat_id, role, content):
    with conn() as c:
        c.execute(
            "INSERT INTO messages (chat_id, role, content) VALUES (?,?,?)",
            (chat_id, role, content),
        )


# ---------- tasks ----------
def list_tasks():
    with conn() as c:
        return [dict(r) for r in c.execute("SELECT * FROM tasks ORDER BY done, id DESC")]


def add_task(text, due=None):
    with conn() as c:
        cur = c.execute("INSERT INTO tasks (text, due) VALUES (?,?)", (text, due))
        return cur.lastrowid


def toggle_task(task_id):
    with conn() as c:
        c.execute("UPDATE tasks SET done = 1 - done WHERE id=?", (task_id,))


def delete_task(task_id):
    with conn() as c:
        c.execute("DELETE FROM tasks WHERE id=?", (task_id,))


# ---------- notes ----------
def list_notes():
    with conn() as c:
        return [dict(r) for r in c.execute("SELECT * FROM notes ORDER BY id DESC")]


def add_note(text):
    with conn() as c:
        cur = c.execute("INSERT INTO notes (text) VALUES (?)", (text,))
        return cur.lastrowid


def delete_note(note_id):
    with conn() as c:
        c.execute("DELETE FROM notes WHERE id=?", (note_id,))
