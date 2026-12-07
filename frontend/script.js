const $ = (id) => document.getElementById(id);
const api = async (url, opts = {}) => {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) throw new Error((await res.text()) || res.statusText);
  return res.json();
};

let currentChat = null;
let busy = false;
let controller = null;

/* ---------- tiny, safe markdown renderer ---------- */
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
}
function markdown(text) {
  const parts = text.split(/```/);
  return parts.map((part, i) => {
    if (i % 2) return `<pre><code>${esc(part.replace(/^[\w-]*\n/, ""))}</code></pre>`;
    let html = "", list = null;
    const close = () => { if (list) { html += `</${list}>`; list = null; } };
    for (const line of part.split("\n")) {
      const ul = line.match(/^\s*[-*]\s+(.*)/), ol = line.match(/^\s*\d+[.)]\s+(.*)/);
      if (ul || ol) {
        const tag = ul ? "ul" : "ol";
        if (list !== tag) { close(); html += `<${tag}>`; list = tag; }
        html += `<li>${inline((ul || ol)[1])}</li>`;
      } else {
        close();
        const h = line.match(/^#{1,4}\s+(.*)/);
        if (h) html += `<p><strong>${inline(h[1])}</strong></p>`;
        else if (line.trim()) html += `<p>${inline(line)}</p>`;
      }
    }
    close();
    return html;
  }).join("");
}

/* ---------- messages ---------- */
function addMessage(role, text, typing = false) {
  const wrap = document.createElement("div");
  wrap.className = `msg ${role}`;
  const bubble = document.createElement("div");
  bubble.className = "bubble" + (typing ? " typing" : "");
  if (role === "assistant") bubble.innerHTML = markdown(text);
  else bubble.textContent = text;
  wrap.appendChild(bubble);
  const box = $("messages");
  box.appendChild(wrap);
  box.scrollTop = box.scrollHeight;
  return bubble;
}

function showWelcome() {
  const h = new Date().getHours();
  const greet = h < 12 ? "Good morning." : h < 18 ? "Good afternoon." : "Good evening.";
  $("messages").innerHTML = `
    <div class="welcome">
      <h1>${greet}<br>What are we getting done?</h1>
      <p>I run on your own computer through Ollama, so your chats stay with you.</p>
      <div class="starters">
        <button>Plan my day around my open tasks</button>
        <button>Help me write a polite follow-up email</button>
        <button>Explain a topic simply: how do vaccines work?</button>
        <button>Give me a 30-minute study plan for Python</button>
      </div>
    </div>`;
  document.querySelectorAll(".starters button").forEach((b) =>
    b.addEventListener("click", () => { $("input").value = b.textContent; send(); })
  );
}

/* ---------- chats ---------- */
async function loadChats() {
  const chats = await api("/api/chats");
  const list = $("chatList");
  list.innerHTML = "";
  chats.forEach((c) => {
    const row = document.createElement("div");
    row.className = "chat-item" + (c.id === currentChat ? " active" : "");
    const t = document.createElement("button");
    t.className = "title"; t.textContent = c.title;
    t.onclick = () => openChat(c.id);
    const d = document.createElement("button");
    d.className = "del"; d.textContent = "Delete"; d.setAttribute("aria-label", `Delete chat ${c.title}`);
    d.onclick = async () => {
      await api(`/api/chats/${c.id}`, { method: "DELETE" });
      if (currentChat === c.id) newChat();
      loadChats();
    };
    row.append(t, d);
    list.appendChild(row);
  });
}

async function openChat(id) {
  currentChat = id;
  const msgs = await api(`/api/chats/${id}/messages`);
  $("messages").innerHTML = "";
  msgs.forEach((m) => addMessage(m.role, m.content));
  $("sidebar").classList.remove("open");
  loadChats();
}

function newChat() {
  currentChat = null;
  showWelcome();
  $("sidebar").classList.remove("open");
  loadChats();
}

/* ---------- sending ---------- */
async function send() {
  const input = $("input");
  const text = input.value.trim();
  if (!text || busy) return;
  input.value = ""; input.style.height = "auto";

  if (await handleCommand(text)) return;

  if (!document.querySelector(".msg")) $("messages").innerHTML = "";
  addMessage("user", text);
  const bubble = addMessage("assistant", "", true);
  bubble.innerHTML = '<span class="thinking">Thinking… the first reply can take a little while as the model loads.</span>';

  busy = true; controller = new AbortController();
  $("sendBtn").textContent = "Stop"; $("sendBtn").classList.add("stop");
  let full = "";
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: currentChat, message: text, model: $("modelSelect").value || null }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(await res.text());
    currentChat = parseInt(res.headers.get("X-Chat-Id"), 10);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      full += decoder.decode(value, { stream: true });
      bubble.innerHTML = markdown(full);
      $("messages").scrollTop = $("messages").scrollHeight;
    }
  } catch (err) {
    if (err.name === "AbortError") {
      bubble.innerHTML = markdown(full ? full + "\n\n*(stopped)*" : "*(stopped)*");
    } else {
      bubble.innerHTML = markdown("Something went wrong: " + err.message);
    }
  } finally {
    bubble.classList.remove("typing");
    busy = false; controller = null;
    $("sendBtn").textContent = "Send"; $("sendBtn").classList.remove("stop");
    loadChats();
  }
}

/* slash commands: /task, /note */
async function handleCommand(text) {
  const m = text.match(/^\/(task|note)\s+(.+)/i);
  if (!m) return false;
  if (!document.querySelector(".msg")) $("messages").innerHTML = "";
  const [, kind, body] = m;
  if (kind.toLowerCase() === "task") {
    await api("/api/tasks", { method: "POST", body: { text: body } });
    addMessage("system", `Task added: ${body}`);
    loadTasks();
  } else {
    await api("/api/notes", { method: "POST", body: { text: body } });
    addMessage("system", `Note saved: ${body}`);
    loadNotes();
  }
  return true;
}

/* ---------- tasks & notes ---------- */
function emptyLi(text) {
  const li = document.createElement("li");
  li.className = "empty"; li.textContent = text;
  return li;
}

async function loadTasks() {
  const tasks = await api("/api/tasks");
  const ul = $("taskList");
  ul.innerHTML = "";
  if (!tasks.length) ul.appendChild(emptyLi("No tasks yet. Add one above."));
  const today = new Date().toISOString().slice(0, 10);
  tasks.forEach((t) => {
    const li = document.createElement("li");
    li.className = "item" + (t.done ? " done" : "");
    const cb = document.createElement("input");
    cb.type = "checkbox"; cb.checked = !!t.done;
    cb.setAttribute("aria-label", `Mark "${t.text}" as done`);
    cb.onchange = async () => { await api(`/api/tasks/${t.id}/toggle`, { method: "POST" }); loadTasks(); };
    const span = document.createElement("span");
    span.className = "text"; span.textContent = t.text;
    if (t.due) {
      const due = document.createElement("small");
      due.className = "due" + (!t.done && t.due < today ? " late" : "");
      due.textContent = (t.due < today && !t.done ? "Overdue: " : "Due ") + t.due;
      span.appendChild(due);
    }
    const x = document.createElement("button");
    x.className = "x"; x.textContent = "Delete"; x.setAttribute("aria-label", `Delete task ${t.text}`);
    x.onclick = async () => { await api(`/api/tasks/${t.id}`, { method: "DELETE" }); loadTasks(); };
    li.append(cb, span, x);
    ul.appendChild(li);
  });
}

async function loadNotes() {
  const notes = await api("/api/notes");
  const ul = $("noteList");
  ul.innerHTML = "";
  if (!notes.length) ul.appendChild(emptyLi("No notes yet. Save something above."));
  notes.forEach((n) => {
    const li = document.createElement("li");
    li.className = "item";
    const span = document.createElement("span");
    span.className = "text"; span.textContent = n.text;
    const x = document.createElement("button");
    x.className = "x"; x.textContent = "Delete"; x.setAttribute("aria-label", `Delete note ${n.text}`);
    x.onclick = async () => { await api(`/api/notes/${n.id}`, { method: "DELETE" }); loadNotes(); };
    li.append(span, x);
    ul.appendChild(li);
  });
}

/* ---------- Ollama status & models ---------- */
async function loadModels() {
  const info = await api("/api/models");
  const status = $("status");
  const sel = $("modelSelect");
  sel.innerHTML = "";
  status.className = "status " + (info.online ? "online" : "offline");
  if (!info.online) {
    $("statusText").textContent = "Ollama is offline";
    sel.innerHTML = `<option value="">${info.default}</option>`;
    return;
  }
  $("statusText").textContent = info.models.length ? "Ollama is running" : "No models installed";
  info.models.forEach((m) => {
    const o = document.createElement("option");
    o.value = m; o.textContent = m;
    if (m.startsWith(info.default)) o.selected = true;
    sel.appendChild(o);
  });
}

/* ---------- voice input (Chrome / Edge) ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SR) {
  $("micBtn").classList.add("hidden");
} else {
  const rec = new SR();
  rec.interimResults = false;
  rec.onresult = (e) => { $("input").value = e.results[0][0].transcript; };
  rec.onend = () => $("micBtn").classList.remove("listening");
  $("micBtn").onclick = () => { $("micBtn").classList.add("listening"); rec.start(); };
}

/* ---------- wiring ---------- */
$("composer").addEventListener("submit", (e) => {
  e.preventDefault();
  if (busy && controller) controller.abort();
  else send();
});
$("input").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
});
$("input").addEventListener("input", (e) => {
  e.target.style.height = "auto";
  e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px";
});
$("newChat").onclick = newChat;
$("menuBtn").onclick = () => $("sidebar").classList.toggle("open");
$("panelBtn").onclick = () => $("panel").classList.toggle("open");

document.querySelectorAll(".tab").forEach((tab) =>
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
    $("tab-tasks").classList.toggle("hidden", tab.dataset.tab !== "tasks");
    $("tab-notes").classList.toggle("hidden", tab.dataset.tab !== "notes");
  })
);

$("taskForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("taskText").value.trim();
  if (!text) return;
  await api("/api/tasks", { method: "POST", body: { text, due: $("taskDue").value || null } });
  $("taskText").value = ""; $("taskDue").value = "";
  loadTasks();
});
$("noteForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("noteText").value.trim();
  if (!text) return;
  await api("/api/notes", { method: "POST", body: { text } });
  $("noteText").value = "";
  loadNotes();
});

showWelcome();
loadChats(); loadTasks(); loadNotes(); loadModels();
setInterval(loadModels, 15000);