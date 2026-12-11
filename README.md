# OkDoc

OkDoc is a voice-first inbox for doctors in Indian OPD, tele-consult, and surgical clinics. A doctor dictates once, between rooms, instead of retyping the same update for the chart, the patient, and the ward. The patient gets a plain-language care page in English, Hindi, or Telugu.

It is a clinical aid. It does not diagnose, and nothing is sent to a patient until the doctor approves it.

## 30-second demo

1. Open the app and sign in. Production uses `OKDOC_DOCTOR_PASSCODE` or, when set, `OKDOC_JUDGE_PASSCODE`. Neither value is in this repository. Locally, if the doctor passcode variable is unset and this is not production, a development fallback is used. It is not printed here.
2. Open **Ramesh Kumar**. Press a sample dictation, then **Structure & Prepare Summary**. Edit a field if you want, then **Approve & Send** and open the patient link.
3. On the clinical board, open Fatima Khan’s chest film or Nandini Joshi’s wrist film. The red banner says SAMPLE / EXAMPLE.

Live app: https://okdoc-mocha.vercel.app  
Repo: https://github.com/scarsymmetry899/okdoc  
No keys required locally: `docker compose up --build`, then http://localhost:3000  
Demo video: https://youtu.be/d6TKIdc7K6U

## Architecture

```mermaid
flowchart LR
  doctor[Doctor inbox]
  patient[Public patient page]
  app[Next.js app on Vercel]
  transcribe["/api/transcribe"]
  wispr[Wispr Flow API optional]
  gemini[Gemini structuring translation and vision]
  mongo[MongoDB Atlas]
  local[Local JSON if no Mongo URI]
  telegram[Telegram]
  resend[Resend email]

  doctor --> app
  patient -->|"/patient/token"| app
  app --> transcribe
  transcribe --> wispr
  transcribe --> gemini
  app --> gemini
  app --> mongo
  app --> local
  app --> telegram
  app --> resend
```

The Next.js app serves the doctor inbox and the public care page. `/api/transcribe` sends audio to the Wispr Flow API only when `WISPR_FLOW_API_KEY` is set. Otherwise it uses Gemini audio, and a doctor can also dictate with the Wispr desktop app straight into the text box. Gemini structures notes, translates Hindi and Telugu, and reads uploaded images and PDFs. Cases are stored in MongoDB Atlas when `MONGODB_URI` is set, and in `data/okdoc-store.json` or memory when it is not. Sending uses Telegram and Resend. Copy and print do not call those APIs.

## Clinical safety

- A care summary is not sent until the doctor presses **Approve & Send**. Drafts stay on the doctor side.
- Parsed uploads stay labelled **AI extracted** until the doctor presses **Confirm findings**.
- If a dictated medicine conflicts with the allergy written on the case, the review panel shows a red warning and keeps the medicine so the doctor can see it.
- If the dictation names a different patient from the open case, the review panel shows a warning. The note is still saved on the open case only if the doctor continues.
- An X-ray or ultrasound reading is an aid, not a diagnosis. Uncertain films are marked low confidence. The doctor confirms what is actually on the film.
- If Gemini errors or rate-limits while structuring, the dictation stays in the box and the screen asks the doctor to try again. The transcript is not discarded.

## Privacy and security

This is what the code does.

- **Where data lives.** With `MONGODB_URI`, cases are in that MongoDB database. Without it, they are in `data/okdoc-store.json` on the server, or in memory if that file cannot be written. The JSON file is not encrypted by the app.
- **What is sent to Gemini.** When `GEMINI_API_KEY` is set, structuring sends the dictation, the open patient’s name and age, allergies, recent visit titles, and up to two attachment files. Translation sends the structured note. Vision parsing sends the uploaded image or PDF. Audio transcription sends the recording. Nothing is sent to Gemini when the key is absent. Public demo patient links do not call Gemini.
- **Patient links.** `/patient/[token]` needs no login. The token is the secret. New links last 30 days (`OKDOC_SHARE_LINK_DAYS` can change that, from 1 to 365). The doctor can press **Revoke patient link**. A revoked link and a link past its expiry return HTTP 410. A link with no expiry time is not described as expired. Anyone who has a live URL can read that care page until it expires or is revoked. Sample tokens are not printed here.
- **Doctor and judge auth.** The inbox requires a passcode. `OKDOC_DOCTOR_PASSCODE` is required in production. `OKDOC_JUDGE_PASSCODE`, when set, signs in to the same doctor session. The session cookie is httpOnly and lasts 7 days. Production will not sign a session without `OKDOC_AUTH_SECRET`. Logout revokes the session id. Failed logins are limited to 5 in 15 minutes, in memory, and in MongoDB when that database is configured. A second server does not share the in-memory counter.
- **No real patient data.** Seed patients, clinics, labs, pharmacies, and registration numbers are invented. The two radiographs are openly licensed films with no name, date, or hospital text on them. See the credits below.
- **What the patient page hides.** The public payload drops the raw dictation, doctor comment, allergy-warning text, email, and Telegram id. It still shows the approved care summary, medicines, and uploaded files on that case.

Limits an auditor should weigh: the sample tokens are guessable because they are in the repo; a patient link is a bearer URL; the local JSON store is plaintext; Gemini receives clinical text and images when a key is set; the development signing secret and development passcode exist only when production env vars are unset.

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
| `OKDOC_SHARE_LINK_DAYS` | Days before a new patient link expires | Optional. Defaults to 30. |

> **MongoDB Atlas Note:** Ensure your current IP (or `0.0.0.0/0` for Vercel) is added under **MongoDB Atlas → Network Access** and URL-encode any special characters in `<db_password>`.

### 3. Run the development server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) for the Doctor Inbox. A patient care page is `/patient/` plus that case’s share token. The token is not listed here.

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

## Known limits

- Login rate limiting is in memory unless MongoDB is configured, so it does not follow a doctor across more than one server.
- Medicine brand names stay in Latin on Hindi and Telugu pages. Common instruction phrases are translated in the app. A live Gemini key translates the rest of a new note.
- A patient link with no expiry time stays open until the doctor revokes it. New links record an expiry.
