# Spectrum CBT — Spectrum Career Institute, Giridih

**Spectrum CBT** is a full-stack, NTA-style Computer-Based Testing (CBT) portal built for **Spectrum Career Institute, Giridih** to conduct **JEE Main**, **JEE Advanced**, and **NEET (UG)** mock tests and Previous Year Question (PYQ) papers.

- **Live Portal:** https://spectrum-cbt-production.up.railway.app
- **Repository:** https://github.com/vedprakashrana/SpectrumCBT

---

## Key Features

### Student Test Series Portal
- **Focused Test Series Experience:** Clean 3-section student workspace (`Dashboard`, `My Test Series`, `My Results`).
- **Organized Test Library:** Filter tests by **All**, **Live Tests**, **Upcoming**, **Attempted**, and **PYQ Papers**, plus exam filters (**JEE Main**, **JEE Advanced**, **NEET**) and PYQ year filtering.
- **Strict Single-Attempt Security:** Enforces single-attempt rules with no test resumption after exit or abandonment, tab-switch monitoring, and automatic submission when the timer expires or the candidate leaves the exam.
- **Post-Test Scorecard & Review:** NTA marking breakdown, accuracy percentage, negative marks lost, subject-wise charts, leaderboard, and question-by-question solution review with zoomable diagrams.

### NTA-Style CBT Exam Engine (`/exam/:testId`)
- Server-synced live countdown timer with auto-submit at `00:00:00`.
- **English ↔ Hindi** language toggle.
- KaTeX rendering for physics, chemistry, and mathematics formulas.
- Click-to-zoom lightbox for question, option, and solution diagrams.
- On-screen **Virtual Numeric Keypad** for `NUMERICAL` questions.
- Color-coded **NTA Question Palette** (*Not Visited*, *Not Answered*, *Answered*, *Marked for Review*, *Answered & Marked for Review*).

### Admin Control Center (`/admin/*`)
- **Live Overview & Student Directory:** Real-time counts for Registered Students (clickable modal with **JEE / NEET** filter and search), Live Tests, Upcoming Tests, Drafts, Question Bank, and Recent Attempts.
- **JSON Test Importer:** Single and multi-file batch import (`.json` / `.csv`) for **Full Mock**, **Part Test**, **Chapter Test**, and **PYQ** papers with automatic metadata detection and detailed validation reporting.
- **Manual Test & Question Builder:** Create tests manually with `Ctrl+V` clipboard screenshot paste, drag-and-drop diagram uploads for questions, options (A–D), and solutions, plus live KaTeX preview.
- **Import from PDF:** Local PDF question extraction (`pdf-parse`) into draft tests.
- **Review, Translate & Publish:** Edit questions inline, attach/update diagrams, schedule start/end windows, publish live, and export test results to CSV.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, Tailwind CSS 4, React Router 7, KaTeX, Recharts, Lucide React
- **Backend:** Node.js, Express, MongoDB, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, Multer, `pdf-parse`
- **Deployment:** Railway (unified Express server serving `/api/*`, `/uploads/*`, and `client/dist`) + MongoDB Atlas

---

## Project Structure

```text
├── client/                 # React + Vite frontend
│   ├── public/             # Static assets (institute logo)
│   ├── src/
│   │   ├── components/     # Shared layouts, KaTeX renderer, zoomable image, navbar
│   │   ├── constants/      # Admin & Student navigation configs
│   │   ├── context/        # AuthContext (JWT persistence)
│   │   ├── pages/          # Admin, Student, Auth, and NTA CBT Exam pages
│   │   ├── services/       # API request client
│   │   └── utils/          # Exam badge helpers
│   └── .env.example
├── server/                 # Express + MongoDB backend
│   ├── config/             # MongoDB connection
│   ├── middleware/         # JWT auth & role authorization
│   ├── models/             # User, Question, Test, TestAttempt schemas
│   ├── routes/             # /api/auth, /api/admin, /api/student
│   ├── services/           # PDF parser & helper services
│   ├── utils/              # Test lifecycle status classifier
│   ├── seed.js             # Initial Admin account setup
│   ├── clearDemoData.js    # One-time demo data cleanup script
│   ├── server.js           # Express entry point + production static serving
│   └── .env.example
├── package.json            # Root build & start scripts for production
└── README.md
```

---

## Local Development Setup

### 1. Clone the repository
```bash
git clone https://github.com/vedprakashrana/SpectrumCBT.git
cd SpectrumCBT
```

### 2. Configure environment variables
Copy the example environment files and fill in your values:

- `server/.env` (from `server/.env.example`):
  - `PORT=5000`
  - `MONGO_URI` — your MongoDB Atlas connection string
  - `JWT_SECRET` — strong secret key for JWT signing
  - `CLIENT_URL=http://localhost:5173`
  - `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` — initial Admin credentials
- `client/.env` (from `client/.env.example`):
  - `VITE_API_URL=http://localhost:5000/api`

### 3. Install dependencies & seed the Admin account
```bash
cd server
npm install
npm run seed

cd ../client
npm install
```

### 4. Run in development
Start the backend and frontend in separate terminals:
```bash
# Terminal 1 (Backend)
cd server
npm run dev

# Terminal 2 (Frontend)
cd client
npm run dev
```

- **Frontend:** http://localhost:5173
- **Backend Health Check:** http://localhost:5000/api/health

---

## Production Build & Deployment

From the project root:
```bash
npm run build
npm start
```

`server/server.js` automatically serves the built Vite bundle (`client/dist`) alongside `/api/*` routes on the configured `PORT`.

---

© 2026 **Spectrum Career Institute, Giridih**. All rights reserved.
