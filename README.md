# OkDoc — Voice-First Clinical Inbox & Multilingual Patient Care Workspace

> **Speak once between OPD rooms.** OkDoc turns short natural voice notes from Indian OPD and tele-consult doctors into structured clinical records and clear, plain-language care views for patients in **English**, **Hindi (हिन्दी)**, and **Telugu (తెలుగు)**.

---

## For judges

- **Live app:** https://okdoc-mocha.vercel.app
- **Doctor inbox:** passcode-protected. Official judges can sign in with the clinic judge passcode configured as the Vercel env var `OKDOC_JUDGE_PASSCODE` (same doctor session as the clinic passcode). The value is not in this repository; the team will share it with official judges on request.
- **No-login patient sample (Ramesh Kumar):** https://okdoc-mocha.vercel.app/patient/ramesh-kumar-4f8b2a9c1e6d
- **Repo:** https://github.com/scarsymmetry899/okdoc
- **Start with no API keys:** `docker compose up --build`, then open http://localhost:3000
- **Demo video:** https://youtu.be/d6TKIdc7K6U

---

## Why OkDoc?

Most Indian OPD, tele-consult, and busy **hospital/surgical doctors** cannot keep walking back and forth between wards, OPD rooms, and the operating theatre (OT) just to check on a patient, read scattered chat threads, and type updates before heading to surgery. Typing the same update three times slows down care and pushes documentation to midnight.

**OkDoc enables a complete two-way voice-first workflow:**
1. **Patient Records Their Problem by Voice:** From their care link, the patient records their entire problem using **Wispr Flow** (or the built-in voice recorder). Both the **audio recording and transcript** are saved directly on their case alongside lab PDFs and wound photos.
2. **Doctor Replays & Dictates Once (Even Between Wards or Before Surgery):** Without walking across the hospital, the doctor opens the case, **replays the patient's exact voice note**, holds **Wispr Flow** (or the in-app mic), and dictates their diagnosis, medicines, follow-up, and consultation window in English, Hindi, or Telugu.
3. **AI Clinical Structuring & Segregation:** **Gemini AI** structures the note into editable clinical fields and segregates plain-language care instructions, Morning/Afternoon/Night medicine schedules, red-flag warnings, and clinic timings in **English**, **Hindi (हिन्दी)**, and **Telugu (తెలుగు)**.
4. **One-Tap Dispatch & Patient Care Link:** Doctor reviews, approves, and sends via **Telegram**, **Email (Resend)**, **Copy**, or **Print Care Sheet**.

---

## Core Features

### 1. Unified Doctor Inbox (Desktop Split View & Mobile-First)
- **Triage & Counters:** Greeting header with live `waiting`, `drafts`, and `sent today` counters.
- **Priority "Next up" Card:** Highlights waiting cases with a 1-tap **"Reply by voice"** button that auto-focuses the dictation box.
- **Filters & Search:** Filter by `All`, `Needs reply`, `Drafts`, `Follow-ups`, and `Sent`, or search by patient name, complaint, or phone.
- **Pre-loaded Sample Cases:**
  - **Ramesh Kumar** (54M, Hindi, Tele-consult — Diabetic foot ulcer + HbA1c 8.4% PDF + Day-5 wound photo)
  - **Lakshmi Devi** (42F, Telugu, In-clinic OPD — Hypothyroidism TSH 7.8 + dry cough + editable draft)
  - **Ananya Sharma** (29F, English, Tele-consult — Day-7 dengue platelet recovery)
- **+ New Patient Case:** Fast modal to open a new OPD or tele-consult case and jump straight to dictation.
- **Light & Dark Mode:** Accessible contrast with `48px` minimum tap targets and `16px` rounded cards.

### 2. Wispr Flow-Ready Voice Dictation & In-App Audio Recording
- **Auto-focused Composer:** Labeled `"Hold Wispr Flow and speak naturally (diagnosis, medicines, follow-up, care instructions, next consult window)"` with live word counter, pulsing waveform, and 1-click **"Try sample dictation"** buttons. Doctors dictate with the **Wispr Flow desktop app**, which types into this box.
- **Built-in Mic Recorder (`/api/transcribe`):** Records audio in-browser as 16 kHz mono WAV and transcribes with **Gemini Audio** (`gemini-3.5-flash-lite` on `v1beta`) by default. The **Wispr Flow Voice Interface API** is used only if `WISPR_FLOW_API_KEY` is set (enterprise access).

### 3. AI Clinical Structuring & Editable Review Panel (`/api/structure`)
- Powered by `@google/genai` (`gemini-3.5-flash-lite`, plus a deterministic local demo fallback if `GEMINI_API_KEY` is omitted).
- Editable structured cards:
  - **Chief Complaint / Context**
  - **Diagnosis / Clinical Impression**
  - **Medicines & Dosage** (`1-0-1`, `1-0-0`, `0-0-1`, `1-1-1`, `SOS` chips, `Before/After/With food`, duration)
  - **Follow-up Date & Available Consultation Timings**
  - **Next Steps & Tests Ordered**
  - **Red-Flag Warning Signs** (high-visibility red border)
- **Low-Confidence Highlights:** Amber `"Check this"` markers on ambiguous doses/durations/fields.
- **Doctor Review Guardrail:** Explicit review notice + `"Save draft"` (`Cmd/Ctrl+S`) and `"Approve & Send"` (`Cmd/Ctrl+Shift+Enter`), plus `Cmd/Ctrl+Enter` to structure.

### 4. Multilingual Dispatch & Public Patient Care View (`/patient/[token]`)
- **Live Preview & Channels:** Switch between `English`, `हिन्दी`, and `తెలుగు` in **Phone Bubble** or **Care Sheet** view, with **Delivery & Activity Log**.
- **One-Click Dispatch:**
  - **Telegram** (`/api/dispatch/telegram` via Telegram Bot API)
  - **Email** (`/api/dispatch/email` via Resend)
  - **Copy** & **Print Care Sheet**
  - **WhatsApp** marked `"Coming soon · Post-MVP"`
- **5-Second Undo Toast:** Immediately revert a dispatch back to `Saved` if sent by mistake.
- **Public Patient Care View (No Login):**
  - Hero card with next visit, doctor's available OPD/tele-consult timings, **Call Clinic**, and **Add to Calendar** (`.ics` download).
  - **Morning / Afternoon / Night** grouped medicine schedule with high-contrast icons.
  - **"Listen"** read-aloud button (`SpeechSynthesis` in `en-IN`, `hi-IN`, `te-IN`).
  - Red **"Go to hospital immediately if..."** warning card.
  - **My Records:** Lab PDF previews, wound photos, and expandable visit history.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript) + React 19
- **Styling:** Tailwind CSS v4 (`Inter`, `Noto Sans Devanagari`, `Noto Sans Telugu`) + `lucide-react`
- **AI:** Google Gemini via `@google/genai` (`interactions.create` with structured JSON Schema, `gemini-3.5-flash-lite`). The Wispr Flow Voice Interface API is optional and used only when `WISPR_FLOW_API_KEY` is set (enterprise).
- **Database:** MongoDB Atlas (`mongodb` Node.js driver) with automatic local JSON (`data/okdoc-store.json`) / in-memory fallback
- **Messaging:** Telegram Bot API & Resend Email API
- **Testing:** Playwright E2E (`@playwright/test`)

---

## Getting Started

### Option A: One-Command Docker Start (Zero Secret Keys Required)
```bash
docker compose up --build
```
Then open [http://localhost:3000](http://localhost:3000). OkDoc starts cleanly with no `.env` file or API keys required (running with pre-loaded Indian OPD cases, built-in local clinical structuring fallback, and preview dispatch mode).

### Option B: Local Node.js Development

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env.local` and fill in your keys:
```bash
cp .env.example .env.local
```

| Variable | Purpose | Required? |
|---|---|---|
| `GEMINI_API_KEY` | Live Gemini clinical structuring, Hindi/Telugu summaries, and in-app audio transcription (`gemini-3.5-flash-lite`) | Recommended (falls back to local demo parser if empty) |
| `WISPR_FLOW_API_KEY` | In-app Wispr Flow Voice Interface API transcription | Optional; used only if set (enterprise). Otherwise the in-app mic uses Gemini audio, and doctors can dictate with the Wispr Flow desktop app into the box. |
| `TELEGRAM_BOT_TOKEN` | Telegram Bot API token from `@BotFather` | Optional (runs in preview mode if empty) |
| `TELEGRAM_DEFAULT_CHAT_ID` | Default Telegram chat ID for quick testing | Optional |
| `RESEND_API_KEY` | Resend API key for email care sheets | Optional (runs in preview mode if empty) |
| `RESEND_FROM_EMAIL` | Sender address (defaults to `OkDoc Clinic <onboarding@resend.dev>`) | Optional |
| `MONGODB_URI` | MongoDB Atlas `mongodb+srv://...` connection string | Optional (falls back to local JSON/in-memory store if empty) |
| `MONGODB_DB` | MongoDB database name (defaults to `okdoc`) | Optional |
| `OKDOC_DOCTOR_PASSCODE` | Clinic doctor passcode | Required in production. Never commit a real value. |
| `OKDOC_AUTH_SECRET` | Session signing secret | Required in production. Never commit a real value. |
| `OKDOC_JUDGE_PASSCODE` | Extra clinic passcode that signs in as the doctor when set | Optional (leave unset for a single passcode). Never commit a real value. |

> **MongoDB Atlas Note:** Ensure your current IP (or `0.0.0.0/0` for Vercel) is added under **MongoDB Atlas → Network Access** and URL-encode any special characters in `<db_password>`.

### 3. Run the development server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) for the Doctor Inbox, or visit [`/patient/ramesh-kumar-4f8b2a9c1e6d`](https://okdoc-mocha.vercel.app/patient/ramesh-kumar-4f8b2a9c1e6d) for a sample Patient Care View.

---

## Verification & Playwright E2E Tests

Run typechecking, linting, production build, and the Playwright E2E suite:
```bash
npx tsc --noEmit
npm run lint
npm run build
npx playwright test --reporter=list
```

The Playwright suite ([tests/okdoc.e2e.spec.ts](tests/okdoc.e2e.spec.ts)) covers:
1. Inbox triage, filters, search, dark mode toggle, and `"Reply by voice"` auto-focus.
2. Sample dictation → AI structuring → collapsible original note → `Save draft` → `Approve & Send` → multilingual & Care Sheet previews → `Copy` dispatch → `Undo (5s)` revert.
3. Attachment PDF preview modal, `+ New Patient Case` creation, and public `/patient/[token]` multilingual care view.
4. Mobile viewport (`390×844`) one-handed navigation and bottom-sheet AI review.

---

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── cases/              # List, create, reset demo cases & update/delete case
│   │   ├── dispatch/
│   │   │   ├── email/          # Resend email care sheet dispatch
│   │   │   └── telegram/       # Telegram Bot API dispatch
│   │   ├── health/             # Integration status endpoint
│   │   ├── share/[token]/      # Public patient lookup by share token
│   │   ├── structure/          # Gemini clinical structuring + EN/HI/TE summaries
│   │   └── transcribe/         # Gemini audio; optional Wispr Flow API if key is set
│   ├── patient/[token]/        # Public no-login Patient Care View
│   ├── globals.css             # Tailwind v4 theme, dark mode, print & waveform styles
│   ├── layout.tsx              # Inter + Noto Sans Devanagari + Noto Sans Telugu fonts
│   └── page.tsx                # Doctor Inbox entry page
├── components/
│   ├── AttachmentModal.tsx     # Lab PDF & wound photo preview + upload modal
│   ├── DoctorInbox.tsx         # Split-view inbox, filters, shortcuts, 5s Undo toast
│   ├── NewCaseModal.tsx        # "+ New Patient Case" modal
│   ├── PatientCareView.tsx     # Multilingual Patient Care View + TTS Listen + .ics
│   ├── PatientWorkspace.tsx    # Timeline, attachments & bottom-pinned dictation dock
│   ├── SendToPatientModal.tsx  # Multilingual preview, Telegram/Email/Copy/Print + log
│   ├── StructuredReviewPanel.tsx # Editable clinical cards, 1-0-1 chips, red flags
│   └── ThemeToggle.tsx         # Light / dark mode switch
└── lib/
    ├── audio-recorder.ts       # Browser 16 kHz mono PCM16 WAV converter
    ├── format-utils.ts         # Status metadata, IST timestamps, .ics generator
    ├── gemini.ts               # @google/genai structured schema & fallback parser
    ├── sample-assets.ts        # Pre-loaded diagnostic & wound preview SVGs
    ├── seed-data.ts            # 3 realistic Indian OPD/tele-consult sample cases
    ├── store.ts                # MongoDB Atlas + local JSON/in-memory store
    └── types.ts                # Shared TypeScript interfaces
```

---

## Example record images

Printout-style lab sheets, prescriptions, pharmacy bills, the discharge advice, and the ultrasound report are generated by `scripts/generate-sample-records.py` for the invented patients. Laboratories, pharmacies, and registration numbers on them are fictional (`Setu Path Laboratory`, `Meadow Chemists`, `Setu Imaging`).

The chest and wrist films are real radiographs, reused under their Wikimedia Commons licences and framed with a sample banner. Details, source URLs, authors, and licences are in [`sample-records/CREDITS.md`](sample-records/CREDITS.md).

- Fatima Khan’s chest PA is a normal film by Mikael Häggström, **CC0**.
- Nandini Joshi’s wrist films are a left distal radius (Colles) fracture by Lucien Monfils, **CC BY-SA 4.0**. The viewer shows that attribution. Our framed copy stays under CC BY-SA 4.0.

Each file carries a visible “SAMPLE / EXAMPLE – not a real medical record” banner. The same findings are stored in a PNG text chunk so OkDoc can parse them when `GEMINI_API_KEY` is not set. New photo or PDF uploads use Gemini vision when that key is present.

## Known issues (pending fixes)

- Login rate limiting (5 failed attempts / 15 minutes) is enforced in this build (in-memory, and in MongoDB when `MONGODB_URI` is set). A multi-instance production deploy still needs that shared store or the limit resets per server.
- Medicine brand names stay in Latin on Hindi and Telugu care sheets. The demo structurer translates known diagnoses, timings, and care lines; a live Gemini key translates the rest.
