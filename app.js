const $ = (id) => document.getElementById(id);
const messagesEl = $("messages");
const promptEl = $("prompt");
const sendBtn = $("sendBtn");
const sidebar = $("sidebar");
const mobileMenu = $("mobileMenu");
const backdrop = $("sidebarBackdrop");
const themeToggle = $("themeToggle");
const statusDot = $("statusDot");
const statusText = $("statusText");
const toast = $("toast");
const researchEl = $("webResearch");
const mobileQuery = window.matchMedia("(max-width: 860px)");

const DEFAULT_DISCLAIMER = "AI can make mistakes. Verify important information using the linked sources.";
let chats = loadChats();
let currentId = null;
let busy = false;
let busySince = 0;
let abortController = null;
let msgSeq = 0;
let toastTimer = 0;
let storageNotice = "";

function loadChats() {
  try {
    const parsed = JSON.parse(localStorage.getItem("myownai_chats") || "[]");
    if (!Array.isArray(parsed)) throw new Error("invalid");
    return parsed.filter((chat) => chat && typeof chat.id === "string" && Array.isArray(chat.messages));
  } catch {
    storageNotice = "Saved chats could not be read, so a new chat was started.";
    return [];
  }
}

function saveChats() {
  try {
    localStorage.setItem("myownai_chats", JSON.stringify(chats));
    return true;
  } catch {
    showToast("This browser could not save the chat.");
    return false;
  }
}

function currentChat() {
  return chats.find((chat) => chat.id === currentId);
}

function safeHttpUrl(value) {
  try {
    const url = new URL(String(value), window.location.origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.href;
  } catch {
    return "";
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatInline(line, sourceCount, idPrefix) {
  let html = escapeHtml(line);
  html = html.replace(/`([^`]+)`/g, '<code class="inline-code">$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\[(\d+)\]/g, (match, number) => {
    const index = Number(number);
    if (index < 1 || index > sourceCount) return match;
    return `<a class="cite" href="#${idPrefix}-src-${index}">[${index}]</a>`;
  });
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return html;
}

function renderMarkdown(raw, sourceCount, idPrefix) {
  const fences = [];
  const text = String(raw || "").replace(/```[^\n`]*\n?([\s\S]*?)```/g, (_, code) => {
    fences.push(`<pre class="code-block"><code>${escapeHtml(code.replace(/\n$/, ""))}</code></pre>`);
    return `%%FENCE${fences.length - 1}%%`;
  });
  const html = [];
  let listType = "";
  const closeList = () => {
    if (!listType) return;
    html.push(listType === "ol" ? "</ol>" : "</ul>");
    listType = "";
  };
  text.split("\n").forEach((line) => {
    const fence = line.match(/^%%FENCE(\d+)%%$/);
    if (fence) {
      closeList();
      html.push(fences[Number(fence[1])]);
      return;
    }
    const bullet = line.match(/^\s*[-*]\s+(.+)/);
    const ordered = line.match(/^\s*\d+\.\s+(.+)/);
    if (bullet) {
      if (listType !== "ul") {
        closeList();
        html.push("<ul>");
        listType = "ul";
      }
      html.push(`<li>${formatInline(bullet[1], sourceCount, idPrefix)}</li>`);
      return;
    }
    if (ordered) {
      if (listType !== "ol") {
        closeList();
        html.push("<ol>");
        listType = "ol";
      }
      html.push(`<li>${formatInline(ordered[1], sourceCount, idPrefix)}</li>`);
      return;
    }
    closeList();
    if (!line.trim()) return;
    html.push(`<p>${formatInline(line, sourceCount, idPrefix)}</p>`);
  });
  closeList();
  return html.join("");
}

function showToast(message, isAlert) {
  toast.textContent = message;
  toast.classList.toggle("is-alert", Boolean(isAlert));
  window.clearTimeout(toastTimer);
  if (message === DEFAULT_DISCLAIMER) return;
  toastTimer = window.setTimeout(() => {
    toast.textContent = DEFAULT_DISCLAIMER;
    toast.classList.remove("is-alert");
  }, 5000);
}

function setStatus(state, label) {
  statusDot.classList.toggle("is-busy", state === "busy");
  statusDot.classList.toggle("is-error", state === "error");
  statusText.textContent = label;
}

function researchLabel() {
  return researchEl.checked ? "Free AI · Web research" : "Free AI";
}

function closeSidebar() {
  sidebar.classList.remove("open");
  syncSidebar();
}

function syncSidebar() {
  const mobile = mobileQuery.matches;
  const open = sidebar.classList.contains("open");
  sidebar.inert = mobile && !open;
  backdrop.hidden = !(mobile && open);
  mobileMenu.setAttribute("aria-expanded", mobile && open ? "true" : "false");
  mobileMenu.setAttribute("aria-label", open ? "Close menu" : "Open menu");
}

function applyTheme(light) {
  document.documentElement.classList.toggle("light", light);
  document.querySelector('meta[name="theme-color"]').setAttribute("content", light ? "#f4f3f8" : "#0e0f12");
  themeToggle.setAttribute("aria-pressed", light ? "true" : "false");
  themeToggle.setAttribute("aria-label", light ? "Switch to dark theme" : "Switch to light theme");
  themeToggle.textContent = light ? "☾" : "☼";
  try {
    localStorage.setItem("myownai_theme", light ? "light" : "dark");
  } catch {
    showToast("This browser could not save the theme.");
  }
}

function syncSendButton() {
  if (busy) {
    sendBtn.disabled = false;
    sendBtn.classList.add("is-stop");
    sendBtn.textContent = "■";
    sendBtn.setAttribute("aria-label", "Stop generating");
    return;
  }
  sendBtn.classList.remove("is-stop");
  sendBtn.textContent = "↑";
  sendBtn.setAttribute("aria-label", "Send message");
  sendBtn.disabled = !promptEl.value.trim();
}

function newChat() {
  const empty = chats.find((chat) => chat.messages.length === 0);
  if (empty) {
    currentId = empty.id;
  } else {
    const chat = { id: crypto.randomUUID(), title: "New chat", messages: [] };
    chats.unshift(chat);
    currentId = chat.id;
  }
  saveChats();
  renderChatList();
  renderMessages();
  closeSidebar();
  promptEl.focus();
}

function renderChatList() {
  const list = $("chatList");
  list.replaceChildren();
  chats.forEach((chat) => {
    const row = document.createElement("div");
    row.className = "chat-row" + (chat.id === currentId ? " active" : "");
    row.setAttribute("role", "listitem");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chat-item";
    button.textContent = chat.title || "New chat";
    if (chat.id === currentId) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => {
      currentId = chat.id;
      renderChatList();
      renderMessages();
      closeSidebar();
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "chat-delete";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Delete ${chat.title || "chat"}`);
    remove.addEventListener("click", () => deleteChat(chat.id));
    row.append(button, remove);
    list.appendChild(row);
  });
}

function deleteChat(id) {
  const dialog = $("confirmDialog");
  dialog.returnValue = "cancel";
  dialog.showModal();
  dialog.addEventListener("close", function onClose() {
    dialog.removeEventListener("close", onClose);
    if (dialog.returnValue !== "delete") return;
    chats = chats.filter((chat) => chat.id !== id);
    if (!chats.length) {
      const chat = { id: crypto.randomUUID(), title: "New chat", messages: [] };
      chats.push(chat);
      currentId = chat.id;
    } else if (currentId === id) {
      currentId = chats[0].id;
    }
    saveChats();
    renderChatList();
    renderMessages();
  });
}

function scrollBottom() {
  const conversation = $("conversation");
  conversation.scrollTop = conversation.scrollHeight;
}

function appendSources(bubble, sources, idPrefix) {
  if (!sources.length) return;
  const wrap = document.createElement("div");
  wrap.className = "sources";
  const title = document.createElement("div");
  title.className = "sources-title";
  title.textContent = "Web sources";
  wrap.appendChild(title);
  sources.forEach((source, index) => {
    const link = document.createElement("a");
    link.className = "source-link";
    link.id = `${idPrefix}-src-${index + 1}`;
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = `${index + 1}. ${source.title || source.url}`;
    wrap.appendChild(link);
  });
  bubble.appendChild(wrap);
}

function appendMessage(role, content, sources, options) {
  const settings = options || {};
  const safeSources = (sources || []).map((source) => ({
    title: source.title || source.url,
    url: safeHttpUrl(source.url)
  })).filter((source) => source.url);
  const row = document.createElement("div");
  row.className = "message " + (role === "user" ? "user" : "assistant");
  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = role === "user" ? "K" : "✦";
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  const idPrefix = "m" + (++msgSeq);
  if (settings.pending) bubble.classList.add("is-pending");
  if (settings.error) bubble.classList.add("is-error");
  if (role === "assistant" && !settings.plain) {
    bubble.classList.add("md");
    bubble.innerHTML = renderMarkdown(content, safeSources.length, idPrefix);
    appendSources(bubble, safeSources, idPrefix);
  } else {
    bubble.textContent = content;
  }
  row.append(avatar, bubble);
  messagesEl.appendChild(row);
  if (settings.scroll !== false) scrollBottom();
  return bubble;
}

function renderMessages() {
  const chat = currentChat();
  messagesEl.replaceChildren();
  $("welcome").hidden = Boolean(chat && chat.messages.length);
  if (!chat) return;
  chat.messages.forEach((message) => {
    appendMessage(message.role, message.content, message.sources, {
      plain: Boolean(message.error),
      error: Boolean(message.error),
      scroll: false
    });
  });
  scrollBottom();
}

function payloadFor(chat) {
  return chat.messages
    .filter((message) => !message.error && message.content)
    .slice(-12)
    .map((message) => ({ role: message.role, content: message.content }));
}

async function sendMessage(text) {
  const question = String(text || "").trim();
  if (busy || !question) return;
  if (!currentChat()) newChat();
  const chat = currentChat();
  if (!chat.messages.length) chat.title = question.slice(0, 38) + (question.length > 38 ? "…" : "");
  chat.messages.push({ role: "user", content: question });
  appendMessage("user", question);
  $("welcome").hidden = true;
  promptEl.value = "";
  promptEl.style.height = "auto";
  renderChatList();
  saveChats();
  busy = true;
  busySince = Date.now();
  syncSendButton();
  setStatus("busy", researchEl.checked ? "Researching and writing…" : "Writing…");
  const loading = appendMessage("assistant", "Working", [], { plain: true, pending: true });
  loading.classList.add("pending-dots");
  abortController = new AbortController();
  const chatId = chat.id;
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: payloadFor(chat), webResearch: researchEl.checked }),
      signal: abortController.signal
    });
    const raw = await response.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error("The server returned an unexpected response. Please try again.");
    }
    if (!response.ok) throw new Error(data.error || "Request failed");
    if (!data.answer) throw new Error("The AI returned an empty response.");
    chat.messages.push({ role: "assistant", content: data.answer, sources: data.sources || [] });
    saveChats();
    if (currentId === chatId) {
      loading.classList.remove("is-pending", "pending-dots");
      loading.classList.add("md");
      const idPrefix = "m" + (++msgSeq);
      const safeSources = (data.sources || []).map((source) => ({
        title: source.title || source.url,
        url: safeHttpUrl(source.url)
      })).filter((source) => source.url);
      loading.innerHTML = renderMarkdown(data.answer, safeSources.length, idPrefix);
      appendSources(loading, safeSources, idPrefix);
      setStatus("ready", researchLabel());
    }
  } catch (error) {
    const stopped = error.name === "AbortError";
    const message = stopped
      ? "You stopped this reply."
      : "I couldn't complete that request. " + error.message;
    chat.messages.push({ role: "assistant", content: message, error: true });
    saveChats();
    if (currentId === chatId && loading.isConnected) {
      loading.classList.remove("is-pending", "pending-dots");
      loading.classList.add("is-error");
      loading.textContent = message;
    }
    setStatus("error", stopped ? "Stopped" : "Request failed");
    showToast(stopped ? "Reply stopped." : message, !stopped);
  } finally {
    busy = false;
    abortController = null;
    syncSendButton();
    if (statusDot.classList.contains("is-error") === false && statusDot.classList.contains("is-busy")) {
      setStatus("ready", researchLabel());
    }
    promptEl.focus();
    scrollBottom();
  }
}

$("composerForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (busy) {
    if (Date.now() - busySince > 400) abortController?.abort();
    return;
  }
  sendMessage(promptEl.value);
});

promptEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    if (busy) return;
    sendMessage(promptEl.value);
  }
});

promptEl.addEventListener("input", () => {
  promptEl.style.height = "auto";
  promptEl.style.height = Math.min(promptEl.scrollHeight, 160) + "px";
  if (!busy && statusDot.classList.contains("is-error")) setStatus("ready", researchLabel());
  syncSendButton();
});

$("newChat").addEventListener("click", newChat);
themeToggle.addEventListener("click", () => applyTheme(!document.documentElement.classList.contains("light")));
mobileMenu.addEventListener("click", () => {
  sidebar.classList.toggle("open");
  syncSidebar();
});
backdrop.addEventListener("click", closeSidebar);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && sidebar.classList.contains("open")) closeSidebar();
});
mobileQuery.addEventListener("change", syncSidebar);

document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => {
    if (busy) return;
    sendMessage(button.dataset.prompt);
  });
});

researchEl.addEventListener("change", () => {
  try {
    localStorage.setItem("myownai_research", researchEl.checked ? "on" : "off");
  } catch {
    showToast("This browser could not save that setting.");
  }
  if (!busy) setStatus("ready", researchLabel());
});

try {
  if (localStorage.getItem("myownai_research") === "off") researchEl.checked = false;
} catch {}

applyTheme(document.documentElement.classList.contains("light"));
syncSidebar();
syncSendButton();
setStatus("ready", researchLabel());

if (storageNotice) showToast(storageNotice, true);
if (chats.length) {
  currentId = chats[0].id;
  renderChatList();
  renderMessages();
} else {
  newChat();
}
