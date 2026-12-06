"use strict";

const $ = (id) => document.getElementById(id);
const chat = $("chat"), input = $("input"), statusEl = $("status"), micBtn = $("mic");
const NOTES_KEY = "nemis-tili-notes";
const SETTINGS_KEY = "nemis-tili-settings";

let sessionId = null;
let busy = false;

// ---------- Settings ----------
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    if (s.micLang) $("micLang").value = s.micLang;
    if (typeof s.ttsOn === "boolean") $("ttsOn").checked = s.ttsOn;
    if (typeof s.autoListen === "boolean") $("autoListen").checked = s.autoListen;
    if (s.rate) $("rate").value = s.rate;
  } catch {}
}
function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({
    micLang: $("micLang").value, ttsOn: $("ttsOn").checked,
    autoListen: $("autoListen").checked, rate: $("rate").value,
  }));
}
["micLang", "ttsOn", "autoListen", "rate"].forEach((id) => $(id).addEventListener("change", saveSettings));

// ---------- Rendering ----------
function renderAi(el, text) {
  el.textContent = "";
  for (const line of text.split("\n")) {
    const span = document.createElement("span");
    span.textContent = line + "\n";
    if (/^\s*DE:/.test(line)) {
      span.className = "de";
      const btn = document.createElement("button");
      btn.className = "speak"; btn.type = "button"; btn.textContent = "🔊";
      btn.title = "Nemischa tinglash";
      btn.onclick = () => speakSegments([{ lang: "de", text: line.replace(/^\s*DE:\s*/, "") }]);
      span.prepend(btn);
    }
    el.appendChild(span);
  }
}
function addMsg(role, text) {
  const el = document.createElement("div");
  el.className = "msg " + role;
  if (role === "ai") renderAi(el, text); else el.textContent = text;
  chat.appendChild(el);
  chat.scrollTop = chat.scrollHeight;
  return el;
}
function setStatus(t) { statusEl.textContent = t || ""; }

// ---------- Text-to-speech ----------
let voices = [];
function refreshVoices() { voices = speechSynthesis.getVoices(); }
if ("speechSynthesis" in window) {
  refreshVoices();
  speechSynthesis.onvoiceschanged = refreshVoices;
}
function pickVoice(prefixes) {
  for (const p of prefixes) {
    const v = voices.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(p));
    if (v) return v;
  }
  return null;
}
function cleanForSpeech(t) {
  return t.replace(/[*_#`>|~]/g, "").replace(/\s+/g, " ").trim();
}
// Lines starting with "DE:" are German; everything else is treated as Uzbek.
function splitSegments(text) {
  const segs = [];
  for (const raw of text.split("\n")) {
    const line = cleanForSpeech(raw);
    if (!line) continue;
    const isDe = /^DE:/.test(line);
    const t = isDe ? line.replace(/^DE:\s*/, "") : line;
    const lang = isDe ? "de" : "uz";
    const last = segs[segs.length - 1];
    if (last && last.lang === lang) last.text += " " + t; else segs.push({ lang, text: t });
  }
  return segs;
}
function speakSegments(segs, onDone) {
  if (!("speechSynthesis" in window)) { onDone && onDone(); return; }
  speechSynthesis.cancel();
  const rate = Number($("rate").value) || 0.9;
  const deVoice = pickVoice(["de-de", "de"]);
  // Uzbek voices are rare in browsers; fall back to Turkish/Russian, then default.
  const uzVoice = pickVoice(["uz", "tr", "ru"]);
  segs.forEach((s, i) => {
    const u = new SpeechSynthesisUtterance(s.text);
    const v = s.lang === "de" ? deVoice : uzVoice;
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = s.lang === "de" ? "de-DE" : "uz-UZ";
    u.rate = rate;
    if (i === segs.length - 1) u.onend = () => onDone && onDone();
    speechSynthesis.speak(u);
  });
  if (!segs.length && onDone) onDone();
}

// ---------- Speech recognition ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false;
if (!SR) {
  micBtn.disabled = true;
  micBtn.title = "Bu brauzer ovozli kiritishni qo'llamaydi (Chrome yoki Edge'dan foydalaning)";
}
function startListening() {
  if (!SR || listening || busy) return;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  rec = new SR();
  rec.lang = $("micLang").value;
  rec.interimResults = true;
  rec.continuous = false;
  let finalText = "";
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
    }
    input.value = (finalText + " " + interim).trim();
  };
  rec.onerror = (e) => {
    if (e.error === "not-allowed") setStatus("Mikrofonga ruxsat berilmadi.");
    else if (e.error === "no-speech") setStatus("Ovoz eshitilmadi. Qayta urinib ko'ring.");
    else setStatus("Mikrofon xatosi: " + e.error);
  };
  rec.onend = () => {
    listening = false;
    micBtn.classList.remove("listening");
    if (finalText.trim()) { input.value = finalText.trim(); send(); }
    else if (!statusEl.textContent.startsWith("Mikrofon")) setStatus("");
  };
  rec.start();
  listening = true;
  micBtn.classList.add("listening");
  setStatus(`Tinglayapman (${rec.lang === "de-DE" ? "nemischa" : "o'zbekcha"})... gapiring`);
}
micBtn.addEventListener("click", () => {
  if (listening) rec && rec.stop(); else startListening();
});

// ---------- Chat ----------
async function sendToServer(text, { hidden = false } = {}) {
  busy = true;
  $("send").disabled = true;
  if (!hidden) addMsg("me", text);
  const aiEl = addMsg("ai", "…");
  setStatus("O'qituvchi javob yozmoqda...");
  let full = "";
  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, text }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || `HTTP ${res.status}`);
    }
    sessionId = res.headers.get("X-Session-Id") || sessionId;
    sessionStorage.setItem("nemis-tili-session", sessionId);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      full += dec.decode(value, { stream: true });
      renderAi(aiEl, full);
      chat.scrollTop = chat.scrollHeight;
    }
    saveHistory("ai", full, hidden ? null : text);
    maybeCaptureNotes(full);
    setStatus("");
    afterReply(full);
  } catch (err) {
    aiEl.remove();
    addMsg("err", "Xato: " + err.message);
    setStatus("");
  } finally {
    busy = false;
    $("send").disabled = false;
  }
}
function afterReply(text) {
  const cont = () => { if ($("autoListen").checked) startListening(); };
  if ($("ttsOn").checked) { setStatus("🔊 O'qituvchi gapirmoqda..."); speakSegments(splitSegments(text), () => { setStatus(""); cont(); }); }
  else cont();
}
function send() {
  const text = input.value.trim();
  if (!text || busy) return;
  input.value = "";
  sendToServer(text);
}
$("composer").addEventListener("submit", (e) => { e.preventDefault(); send(); });
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
});

// Visible transcript is kept in sessionStorage so a page reload keeps it.
function saveHistory(role, aiText, userText) {
  const h = JSON.parse(sessionStorage.getItem("nemis-tili-history") || "[]");
  if (userText) h.push({ role: "me", text: userText });
  h.push({ role, text: aiText });
  sessionStorage.setItem("nemis-tili-history", JSON.stringify(h));
}

// ---------- Student notes ----------
function maybeCaptureNotes(text) {
  const idx = text.search(/O[‘'’`]?quvchi qaydi/i);
  if (idx === -1) return;
  const note = `${new Date().toLocaleDateString()}\n${text.slice(idx).trim()}`;
  $("notes").value = note;
  localStorage.setItem(NOTES_KEY, note);
  setStatus("O'quvchi qaydi saqlandi ✔");
}
$("toggleNotes").onclick = () => { $("notesPanel").hidden = !$("notesPanel").hidden; };
$("saveNotes").onclick = () => { localStorage.setItem(NOTES_KEY, $("notes").value); setStatus("Qayd saqlandi ✔"); };
$("clearNotes").onclick = () => {
  if (confirm("Qaydni o'chirasizmi?")) { $("notes").value = ""; localStorage.removeItem(NOTES_KEY); }
};
$("downloadNotes").onclick = () => {
  const blob = new Blob([$("notes").value], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "oquvchi-qaydi.txt"; a.click();
  URL.revokeObjectURL(a.href);
};

// ---------- Lesson lifecycle ----------
async function newLesson() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (sessionId) fetch("/api/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId }) });
  sessionId = null;
  sessionStorage.removeItem("nemis-tili-session");
  sessionStorage.removeItem("nemis-tili-history");
  chat.textContent = "";
  const notes = (localStorage.getItem(NOTES_KEY) || "").trim();
  const start = notes ? `[O‘QUVCHI QAYDI]\n${notes}\n[/O‘QUVCHI QAYDI]\n\n[BOSHLASH]` : "[BOSHLASH]";
  await sendToServer(start, { hidden: true });
}
$("newLesson").onclick = () => { if (!busy) newLesson(); };

// ---------- Init ----------
loadSettings();
$("notes").value = localStorage.getItem(NOTES_KEY) || "";
sessionId = sessionStorage.getItem("nemis-tili-session");
const saved = JSON.parse(sessionStorage.getItem("nemis-tili-history") || "[]");
if (sessionId && saved.length) saved.forEach((m) => addMsg(m.role, m.text));
else newLesson();
