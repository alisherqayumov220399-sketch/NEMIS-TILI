import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SYSTEM_PROMPT = readFileSync(path.join(here, "prompts", "system.md"), "utf8");

const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const EFFORT = process.env.CLAUDE_EFFORT || "medium"; // low | medium | high | xhigh | max
const PORT = Number(process.env.PORT) || 3000;

// Credentials: ANTHROPIC_API_KEY, or a profile from `ant auth login`.
const client = new Anthropic();

// sessionId -> full message history (assistant content kept exactly as returned,
// so thinking/fallback blocks are echoed back unchanged on the next request).
const sessions = new Map();
const MAX_SESSIONS = 500;

function getSession(id) {
  if (id && sessions.has(id)) return { id, messages: sessions.get(id) };
  const newId = randomUUID();
  if (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
  sessions.set(newId, []);
  return { id: newId, messages: sessions.get(newId) };
}

const app = express();
app.use(express.json({ limit: "200kb" }));
app.use(express.static(path.join(here, "public")));

// ---------- ElevenLabs (optional): natural TTS + speech-to-text ----------
// The key stays on the server; the browser never sees it.
const EL_KEY = process.env.ELEVENLABS_API_KEY || "";
const EL_VOICE = process.env.ELEVENLABS_VOICE_ID || "JBFqnCBsd6RMkjVDRZzb";
const EL_TTS_MODEL = process.env.ELEVENLABS_TTS_MODEL || "eleven_v4_turbo";
const EL_STT_MODEL = process.env.ELEVENLABS_STT_MODEL || "scribe_v1";
const EL_BASE = "https://api.elevenlabs.io/v1";

async function elError(r) {
  const body = await r.text().catch(() => "");
  console.error(`ElevenLabs ${r.status}: ${body.slice(0, 500)}`);
  if (r.status === 401) return "ElevenLabs API kaliti noto'g'ri.";
  if (r.status === 429) return "ElevenLabs limiti yoki kreditlari tugadi.";
  return `ElevenLabs xatosi (${r.status}).`;
}

app.get("/api/config", (_req, res) => {
  res.json({ elevenlabs: Boolean(EL_KEY) });
});

app.post("/api/tts", async (req, res) => {
  if (!EL_KEY) return res.status(501).json({ error: "ElevenLabs sozlanmagan" });
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text || text.length > 3000) return res.status(400).json({ error: "Matn bo'sh yoki juda uzun" });
  try {
    const r = await fetch(
      `${EL_BASE}/text-to-speech/${encodeURIComponent(EL_VOICE)}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": EL_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({ text, model_id: EL_TTS_MODEL }),
      },
    );
    if (!r.ok) return res.status(502).json({ error: await elError(r) });
    res.setHeader("Content-Type", "audio/mpeg");
    res.send(Buffer.from(await r.arrayBuffer()));
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "ElevenLabs bilan aloqa yo'q." });
  }
});

app.post("/api/stt", express.raw({ type: () => true, limit: "15mb" }), async (req, res) => {
  if (!EL_KEY) return res.status(501).json({ error: "ElevenLabs sozlanmagan" });
  if (!req.body?.length) return res.status(400).json({ error: "Audio bo'sh" });
  try {
    const form = new FormData();
    const type = req.headers["content-type"] || "audio/webm";
    form.append("file", new Blob([req.body], { type }), "speech." + (type.includes("mp4") ? "mp4" : "webm"));
    form.append("model_id", EL_STT_MODEL);
    // Language is auto-detected, so German and Uzbek both work without switching.
    const r = await fetch(`${EL_BASE}/speech-to-text`, {
      method: "POST",
      headers: { "xi-api-key": EL_KEY },
      body: form,
    });
    if (!r.ok) return res.status(502).json({ error: await elError(r) });
    const j = await r.json();
    res.json({ text: (j.text || "").trim(), language: j.language_code || null });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "ElevenLabs bilan aloqa yo'q." });
  }
});

app.post("/api/chat", async (req, res) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text) return res.status(400).json({ error: "Bo'sh xabar" });
  if (text.length > 20000) return res.status(400).json({ error: "Xabar juda uzun" });

  const session = getSession(req.body?.sessionId);
  const userMsg = { role: "user", content: text };

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("X-Session-Id", session.id);
  res.setHeader("Cache-Control", "no-cache");

  try {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: EFFORT },
      cache_control: { type: "ephemeral" },
      system: SYSTEM_PROMPT,
      messages: [...session.messages, userMsg],
    });

    stream.on("text", (delta) => res.write(delta));
    const final = await stream.finalMessage();

    if (final.stop_reason === "refusal") {
      res.write("\n\n(Kechirasiz, bu so'rovga javob bera olmayman. Keling, darsni davom ettiramiz.)");
    } else {
      session.messages.push(userMsg, { role: "assistant", content: final.content });
    }
    if (final.stop_reason === "max_tokens") res.write("\n\n(Javob uzilib qoldi.)");
    res.end();
  } catch (err) {
    console.error(err);
    let msg = "Server xatosi. Birozdan keyin qayta urinib ko'ring.";
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.CredentialsError) msg = "API kaliti noto'g'ri yoki sozlanmagan (ANTHROPIC_API_KEY yoki `ant auth login`).";
    else if (err instanceof Anthropic.RateLimitError) msg = "So'rovlar limiti oshdi. Bir daqiqadan keyin urinib ko'ring.";
    else if (err instanceof Anthropic.APIConnectionError) msg = "Claude API bilan aloqa yo'q.";
    if (!res.headersSent) res.status(500).json({ error: msg });
    else res.end(`\n\n[Xato: ${msg}]`);
  }
});

app.post("/api/reset", (req, res) => {
  if (req.body?.sessionId) sessions.delete(req.body.sessionId);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Nemis tili o'qituvchisi: http://localhost:${PORT}  (model: ${MODEL}, effort: ${EFFORT}, ElevenLabs: ${EL_KEY ? "yoqilgan" : "o'chiq"})`);
});
