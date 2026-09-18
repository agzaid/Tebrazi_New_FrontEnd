<p align="center">
  <img src="client/public/assets/logo.png" alt="Tebrazi Logo" width="80" />
</p>

<h1 align="center">Tebrazi by MicroMind</h1>

<p align="center">
  <strong>Physician-first healthcare platform for connected medicine</strong><br/>
  Clinical documentation • Prescription management • Patient health vault • AI-powered insights
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white" />
  <img src="https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white" />
  <img src="https://img.shields.io/badge/PostgreSQL-14+-4169E1?logo=postgresql&logoColor=white" />
  <img src="https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma&logoColor=white" />
  <img src="https://img.shields.io/badge/PWA-Ready-5A0FC8?logo=pwa&logoColor=white" />
  <img src="https://img.shields.io/badge/License-Apache%202.0-blue.svg" />
</p>

---

## Vision

Become the **digital infrastructure layer for connected medicine** across the MENA region — starting with private clinics.

Tebrazi connects physicians and patients through a social graph model, automating clinical documentation via AI-powered voice/text → SOAP note generation, with integrated prescription management, family health tracking, and real-time analytics.

---

## Platform Overview

| Dimension | Details |
|-----------|---------|
| **Pages** | 35 React pages (lazy-loaded) |
| **Components** | 26 reusable components |
| **API Routes** | 24 Express.js route files |
| **Database Models** | 47 Prisma models |
| **Schema** | 1,265 lines |
| **Languages** | English, Arabic (RTL), French, German, Swahili |
| **Themes** | Dark (default) + Light — Executive Gold design system |
| **PWA** | Installable, service worker, offline shell |

---

## Feature Matrix (74 Features)

### Clinical Core
| Feature | Description |
|---------|-------------|
| 🏥 **Clinic Management** | Multi-clinic support, working hours, staff invitation, clinic switcher |
| 👩‍⚕️ **Patient Management** | Connection graph, patient search, tags, pinned notes |
| 📝 **Visit Documentation** | Voice recording → AI transcription → SOAP generation, ICD coding, templates |
| 💊 **Prescriptions** | Auto-extraction from SOAP, drug interaction checks, branded PDF, drug database, favorites |
| 🔬 **Investigations** | Lab orders with templates, status tracking, result upload/review |
| 👨‍👩‍👧 **Family Health** | Subprofiles (spouse, children, elderly), shared health vault, screening recommendations |

### Scheduling & Communication
| Feature | Description |
|---------|-------------|
| 📅 **Appointments** | Time slot config, calendar view, walk-in queue, recurring, reminders |
| 📹 **Telemedicine** | Video consultations, in-call SOAP notes, virtual waiting room |
| 💬 **Messages** | Patient messaging, conversation threads |
| 🔔 **Notifications** | In-app center, follow-up reminders, push notifications |
| ✉️ **Email** | Configurable email service (Resend / SMTP) |

### Analytics & Revenue
| Feature | Description |
|---------|-------------|
| 📊 **Clinic Analytics** | 4-tab dashboard: overview, demographics, revenue, prescriptions |
| 💳 **Payments** | Consultation fees, collection, revenue dashboard, Egypt-specific (Fawry/Vodafone) |
| 🤖 **AI Report Bot** | Conversational analytics with natural language queries |

### Community & Knowledge
| Feature | Description |
|---------|-------------|
| 📰 **Physician Newsfeed** | Articles, comments, case study export |
| 🎓 **Specialty Clubs** | Community groups by medical specialty |
| 🔬 **Clinical Research** | Research tools, CME integration |
| 📚 **Campus** | Learning courses and educational content |

### Platform
| Feature | Description |
|---------|-------------|
| ⚙️ **Settings** | Profile, appearance, organization, team, subscription, data export, account deletion |
| 📱 **Mobile Responsive** | Hamburger sidebar, slide-in drawer, overlay, touch-friendly |
| 🔖 **Research Mode** | Distraction-free full-width reading mode |
| 🔐 **Authentication** | JWT, role-based access (Admin/Physician/Receptionist/Patient) |

---

## Tech Stack

```
┌─────────────────────────────────────────────┐
│                  CLIENT                      │
│  React 18 • Vite • React Router 6           │
│  Lucide Icons • Recharts • i18next          │
│  Axios • React-Markdown • Leaflet           │
├─────────────────────────────────────────────┤
│                  SERVER                      │
│  Node.js • Express.js • Prisma ORM          │
│  JWT Auth • bcrypt • multer • cors          │
├─────────────────────────────────────────────┤
│                 DATABASE                     │
│  PostgreSQL 14+                              │
│  47 models • 1,265-line Prisma schema       │
├─────────────────────────────────────────────┤
│               INTEGRATIONS                   │
│  MicroMind AI Core • AWS S3 (optional)      │
│  Resend / SMTP Email • WebRTC               │
└─────────────────────────────────────────────┘
```

---

## Quick Start

### Prerequisites

- **Node.js** ≥ 18
- **PostgreSQL** ≥ 14
- **npm** ≥ 9

### 1. Clone & Install

```bash
git clone <repository-url>
cd Tebrazi

# Install server dependencies
cd server && npm install

# Install client dependencies
cd ../client && npm install
```

### 2. Configure Environment

```bash
cd server
cp .env.example .env
```

Edit `.env` with your values:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/tebrazi"
JWT_SECRET="your-64-char-random-secret"
JWT_EXPIRES_IN="7d"
PORT=3000
NODE_ENV="development"
CORS_ORIGIN="http://localhost:5173"

# AI Integration (optional — get keys from https://create.aimicromind.com)
AI_API_URL="https://dev.aimicromind.com"
AI_API_KEY="your-api-key"
```

### 3. Database Setup

```bash
cd server

# Generate Prisma client
npx prisma generate

# Run migrations
npx prisma migrate dev

# Seed demo data
npm run prisma:seed
```

### 4. Start Development

```bash
# Terminal 1 — Backend
cd server && npm run dev
# → Server on http://localhost:3000

# Terminal 2 — Frontend
cd client && npm run dev
# → App on http://localhost:5173
```

### 5. Login

Open `http://localhost:5173` and use any test account:

| Account | Email | Type | Password |
|---------|-------|------|----------|
| Dr. Ahmed | `dr.ahmed@tebrazi.com` | Physician (Cardiology) | `Admin123!` |
| Dr. Fatima | `dr.fatima@tebrazi.com` | Physician (Family Med) | `Admin123!` |
| Sarah | `sarah@tebrazi.com` | Patient | `Admin123!` |
| Khalid | `khalid@tebrazi.com` | Patient | `Admin123!` |
| Nour | `nour@tebrazi.com` | Receptionist | `Admin123!` |
| Admin | `admin@tebrazi.com` | Platform Admin | `Admin123!` |

---

## Project Structure

```
Tebrazi/
├── client/                     # React Frontend (Vite)
│   ├── public/
│   │   ├── assets/             # Logo, images
│   │   ├── manifest.json       # PWA manifest
│   │   └── sw.js               # Service worker
│   ├── src/
│   │   ├── components/         # 26 reusable components
│   │   │   ├── AppLayout.jsx   # Main shell (mobile responsive)
│   │   │   ├── Sidebar.jsx     # Navigation sidebar
│   │   │   ├── ClinicSwitcher.jsx
│   │   │   ├── NotificationCenter.jsx
│   │   │   ├── AIAgentChat.jsx
│   │   │   ├── PrescriptionPanel.jsx
│   │   │   ├── InvestigationPanel.jsx
│   │   │   └── ...
│   │   ├── pages/              # 35 page components
│   │   │   ├── HomePage.jsx
│   │   │   ├── VisitDetailPage.jsx
│   │   │   ├── AppointmentsPage.jsx
│   │   │   ├── SettingsPage.jsx
│   │   │   └── ...
│   │   ├── contexts/           # React context (ClinicContext)
│   │   ├── services/           # API service (axios)
│   │   ├── i18n/               # 5-locale translations
│   │   └── App.jsx             # Route definitions
│   └── vite.config.js
│
├── server/                     # Node.js Backend (Express)
│   ├── prisma/
│   │   ├── schema.prisma       # 47 models, 1265 lines
│   │   ├── seed.js             # Demo data seeder
│   │   └── migrations/
│   ├── src/
│   │   ├── routes/             # 24 API route files
│   │   │   ├── auth.js         # JWT auth + data export + account deletion
│   │   │   ├── visits.js       # SOAP documentation
│   │   │   ├── prescriptions.js
│   │   │   ├── appointments.js
│   │   │   ├── payments.js
│   │   │   ├── telemedicine.js
│   │   │   ├── newsfeed.js
│   │   │   └── ...
│   │   ├── services/           # Business logic (AI, PDF, email)
│   │   ├── middleware/         # Auth middleware
│   │   └── index.js            # Express app entry
│   └── .env.example
│
└── Master_plan_Dr-Ahmed_implementation_plan.md  # 13-phase feature plan
```

---

## Database Schema (Key Models)

```mermaid
erDiagram
    User ||--o| PhysicianProfile : has
    User ||--o| PatientProfile : has
    PhysicianProfile ||--o{ Clinic : owns
    Clinic ||--o{ ClinicStaff : employs
    PatientProfile ||--o{ FamilySubprofile : contains
    User ||--o{ DoctorPatientConnection : connects
    Visit ||--|| Clinic : "conducted at"
    Visit ||--o{ Prescription : generates
    Visit ||--o{ Investigation : orders
    FamilySubprofile ||--o{ Allergy : has
    FamilySubprofile ||--o{ ChronicCondition : has
    FamilySubprofile ||--o{ CurrentMedication : takes
    Clinic ||--o{ TimeSlot : configures
    TimeSlot ||--o{ Appointment : schedules
    User ||--o{ Payment : makes
    User ||--o{ Notification : receives
```

---

## User Roles

| Role | Capabilities |
|------|-------------|
| **Physician** | Full clinical access: visits, prescriptions, analytics, telemedicine, patient management |
| **Patient** | Health profile, family management, health vault, timeline, appointment booking, messaging |
| **Receptionist** | Patient check-in, appointment management (restricted clinical access) |
| **Admin** | Full platform access, organization management, team administration |

---

## API Reference

All endpoints are prefixed with `/api/`.

| Route File | Prefix | Key Endpoints |
|-----------|--------|---------------|
| `auth.js` | `/auth` | Login, register, profile, export-data, delete-account |
| `visits.js` | `/visits` | CRUD visits, SOAP notes, AI generation |
| `prescriptions.js` | `/prescriptions` | Create, sign, send, PDF generation |
| `appointments.js` | `/appointments` | Slots, booking, walk-in, recurring |
| `connections.js` | `/connections` | Doctor-patient graph, invitations |
| `patients.js` | `/patients` | Profiles, family, health data |
| `clinics.js` | `/clinics` | CRUD clinics, staff, working hours |
| `payments.js` | `/payments` | Fees, collection, invoices, refunds |
| `telemedicine.js` | `/telemedicine` | Video sessions, waiting room |
| `analytics.js` | `/analytics` | Demographics, revenue, prescriptions |
| `newsfeed.js` | `/newsfeed` | Articles, comments, research |
| `notifications.js` | `/notifications` | In-app notifications |
| `messages.js` | `/messages` | Patient-physician messaging |
| `reminders.js` | `/reminders` | Follow-up reminders |

---

## NPM Scripts

### Server

```bash
npm run dev            # Start with nodemon (hot-reload)
npm start              # Production start
npm run prisma:generate # Generate Prisma client
npm run prisma:migrate  # Run database migrations
npm run prisma:seed     # Seed demo data
npm run prisma:studio   # Open Prisma Studio (visual DB editor)
```

### Client

```bash
npm run dev      # Start Vite dev server
npm run build    # Production build
npm run preview  # Preview production build
```

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `JWT_SECRET` | ✅ | Secret for JWT signing (64+ chars) |
| `JWT_EXPIRES_IN` | ✅ | Token expiry (`7d`) |
| `PORT` | ❌ | Server port (default: `3000`) |
| `NODE_ENV` | ❌ | `development` / `production` |
| `CORS_ORIGIN` | ❌ | Frontend URL for CORS |
| `AI_API_URL` | ❌ | MicroMind AI endpoint |
| `AI_API_KEY` | ❌ | MicroMind API key |
| `RESEND_API_KEY` | ❌ | Email service (Resend) |
| `CLIENT_URL` | ❌ | Frontend URL for email links |

---

## Design System

Tebrazi uses the **Executive Gold** design language:

- **Primary:** `#E0AA3E` (Gold)
- **Background:** `#0F0F0F` (Deep Black)
- **Surface:** `#1A1A1A` (Dark Gray)
- **Text:** `#F2F3EC` (Warm White)
- **Accent:** `#1e3a5f` (Navy Blue)
- **Typography:** System fonts with premium weight hierarchy
- **Theme:** Dark/Light toggle with CSS custom properties
- **RTL:** Full right-to-left support for Arabic

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development guidelines.

## License

This project is licensed under the Apache License 2.0 — see [LICENSE](LICENSE).

---

<p align="center">
  Built with ❤️ by <strong>MicroMind</strong><br/>
  <em>Digital Healthcare Infrastructure for the MENA Region</em>
</p>
