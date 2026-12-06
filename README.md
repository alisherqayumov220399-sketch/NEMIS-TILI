# NEMIS-TILI — ovozli nemis tili AI o'qituvchisi

O'zbek tilida tushuntiradigan, nemis tilini suhbat orqali o'rgatadigan ovozli AI o'qituvchi (Claude API asosida).

## Imkoniyatlar
- 🎤 **Ovozli kiritish** — brauzerning nutqni tanish funksiyasi (nemischa yoki o'zbekcha).
- 🔊 **Ovozli javob** — `DE:` bilan boshlangan nemischa qatorlar nemis ovozida, qolgani o'zbek (bo'lmasa turk/rus) ovozida o'qiladi. Har bir nemischa jumla yonida 🔊 tugmasi bor.
- 🗣 **Jonli suhbat** rejimi — AI gapirib bo'lgach, mikrofon avtomatik yoqiladi.
- 📋 **Diagnostika → dars → xatolarni tuzatish → test** — o'qituvchi roli `prompts/system.md` faylida.
- 📝 **O'quvchi qaydi** — dars oxirida AI tuzgan qayd brauzerda saqlanadi va keyingi «Yangi dars»da AI undan davom etadi. `.txt` qilib yuklab olish mumkin.

## Ishga tushirish
Node.js 20+ kerak.

```bash
npm install
```

Claude API kirish ma'lumoti (biri yetarli):

```bash
ant auth login   # yoki: export ANTHROPIC_API_KEY=sk-ant-...
```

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

## Muhim cheklov — talaffuz
AI audioni o'zi eshitmaydi: brauzer nutqingizni matnga aylantiradi va AI faqat shu matnni ko'radi. Shu sababli talaffuz haqidagi fikrlar taxminiy bo'ladi va AI buni ochiq aytadi.

## Tuzilma
```
server.js          Express server, Claude API bilan streaming suhbat
prompts/system.md  O'qituvchi roli (tizim prompti)
public/            Brauzer ilovasi (ovoz, chat, o'quvchi qaydi)
```
