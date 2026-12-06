# NEMIS-TILI — ovozli nemis tili AI o'qituvchisi

O'zbek tilida tushuntiradigan, nemis tilini suhbat orqali o'rgatadigan ovozli AI o'qituvchi (Claude API asosida).

## Imkoniyatlar
- 🎤 **Ovozli kiritish** — brauzerning nutqni tanish funksiyasi (nemischa yoki o'zbekcha).
- 🔊 **Ovozli javob** — `DE:` bilan boshlangan nemischa qatorlar nemis ovozida, qolgani o'zbek (bo'lmasa turk/rus) ovozida o'qiladi. Har bir nemischa jumla yonida 🔊 tugmasi bor.
- 🎙 **ElevenLabs (ixtiyoriy)** — kalit berilsa, tabiiy ElevenLabs ovozi va ElevenLabs nutqni tanish (Scribe) ishlatiladi: tilni tanlash shart emas, nemischa va o'zbekcha avtomatik aniqlanadi. Kalit bo'lmasa yoki xato bo'lsa, brauzer ovozi ishlatiladi.
- 🗣 **Jonli suhbat** rejimi — AI gapirib bo'lgach, mikrofon avtomatik yoqiladi.
- 📋 **Diagnostika → dars → xatolarni tuzatish → test** — o'qituvchi roli `prompts/system.md` faylida.
- 📝 **O'quvchi qaydi** — dars oxirida AI tuzgan qayd brauzerda saqlanadi va keyingi «Yangi dars»da AI undan davom etadi. `.txt` qilib yuklab olish mumkin.

## Ishga tushirish
Node.js 22.9+ kerak.

```bash
npm install
```

Kalitlarni `.env` fayliga yozing (bu fayl git'ga yuklanmaydi):

```bash
cp .env.example .env
```

`.env` ichida `ANTHROPIC_API_KEY` (yoki uning o'rniga `ant auth login`) va xohlasangiz `ELEVENLABS_API_KEY` ni to'ldiring.

```bash
npm start
```

So'ng **Chrome yoki Edge**da `http://localhost:3000` ni oching (ovozli kiritish Firefox/Safari'da cheklangan). Mikrofonga ruxsat bering.

### Sozlamalar (ixtiyoriy)
| O'zgaruvchi | Standart | Izoh |
|---|---|---|
| `CLAUDE_MODEL` | `claude-opus-5-5` | Model |
| `CLAUDE_EFFORT` | `medium` | `low` — tezroq javob, `high` — chuqurroq |
| `PORT` | `3000` | Server porti |
| `ELEVENLABS_API_KEY` | — | Berilsa, ElevenLabs ovozi va nutqni tanish yoqiladi |
| `ELEVENLABS_VOICE_ID` | `JBFqnCBsd6RMkjVDRZzb` | ElevenLabs ovozi (Voices bo'limidan ID) |
| `ELEVENLABS_TTS_MODEL` | `eleven_v4_turbo` | Ovoz modeli (o'zbekcha + nemischa, tez) |
| `ELEVENLABS_STT_MODEL` | `scribe_v1` | Nutqni tanish modeli |

ElevenLabs kaliti faqat serverda turadi, brauzerga yuborilmaydi.

## Muhim cheklov — talaffuz
AI audioni o'zi eshitmaydi: brauzer yoki ElevenLabs nutqingizni matnga aylantiradi va AI faqat shu matnni ko'radi. Shu sababli talaffuz haqidagi fikrlar taxminiy bo'ladi va AI buni ochiq aytadi.

## Tuzilma
```
server.js          Express server, Claude API bilan streaming suhbat
prompts/system.md  O'qituvchi roli (tizim prompti)
public/            Brauzer ilovasi (ovoz, chat, o'quvchi qaydi)
```
