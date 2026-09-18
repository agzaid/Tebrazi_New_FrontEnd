# 🚀 Tebrazi — Quick Start Guide

> **Get Tebrazi running locally in 5 minutes.**

---

## Prerequisites

| Tool | Version | Check |
|------|---------|-------|
| Node.js | 18+ | `node --version` |
| PostgreSQL | 14+ | `psql --version` |
| npm | 9+ | `npm --version` |

---

## Step 1: Install Dependencies

```bash
# Clone the repository
git clone <repository-url>
cd Tebrazi

# Install server dependencies
cd server && npm install

# Install client dependencies
cd ../client && npm install
```

---

## Step 2: Configure Database

```bash
cd server

# Copy the environment template
cp .env.example .env
```

Open `server/.env` and fill in your PostgreSQL connection:

```env
DATABASE_URL="postgresql://username:password@localhost:5432/tebrazi"
JWT_SECRET="generate-a-random-64-character-string-here"
```

> **Tip:** Generate a JWT secret with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

Then run the database setup:

```bash
# Generate Prisma client
npx prisma generate

# Create all 47 database tables
npx prisma migrate dev

# Seed demo data (7 users, 2 clinics, sample visits)
npm run prisma:seed
```

You should see:

```
🌱 TEBRAZI — Database Seeding
═══════════════════════════════════════════
✅ Created organization: Tebrazi
✅ Created organization: Cairo Heart Clinic
✅ Created organization: Gulf Family Clinic
...
🎉 SEEDING COMPLETE!
```

---

## Step 3: Launch

Open **two terminals**:

```bash
# Terminal 1 — Backend (port 3000)
cd server && npm run dev

# Expected output:
# 🚀 Tebrazi by MicroMind Server
# 📡 Server running on port 3000
# ✅ Health check: http://localhost:3000/api/health
```

```bash
# Terminal 2 — Frontend (port 5173)
cd client && npm run dev

# Expected output:
# VITE v5.x.x  ready in ~500ms
# ➜  Local: http://localhost:5173/
```

Open **http://localhost:5173** in your browser.

---

## Step 4: Login

All accounts use password: **`Admin123!`**

| Account | Email | Role | Has Demo Data |
|---------|-------|------|---------------|
| **Dr. Ahmed** | `dr.ahmed@tebrazi.com` | Physician (Cardiology) | Clinic, visits, prescriptions, connections |
| **Dr. Fatima** | `dr.fatima@tebrazi.com` | Physician (Family Medicine) | Clinic, connections |
| **Sarah** | `sarah@tebrazi.com` | Patient | Health profile, family, allergies |
| **Khalid** | `khalid@tebrazi.com` | Patient | Health profile, family |
| **Nour** | `nour@tebrazi.com` | Receptionist | Staff at Cairo Heart Clinic |
| **Admin** | `admin@tebrazi.com` | Platform Admin | Full access |

**Start with `dr.ahmed@tebrazi.com`** — this account has the most demo data.

---

## Step 5: Explore

### As Dr. Ahmed (Physician)

| Page | What You'll See |
|------|----------------|
| **Dashboard** `/` | Stats cards, quick actions |
| **My Patients** `/connections` | Sarah and Khalid's connections |
| **Visits** `/visits` | Sample completed visit with SOAP notes |
| **Prescriptions** `/prescriptions` | Signed prescription for Khalid's father |
| **My Clinics** `/clinics` | Cairo Heart Clinic details |
| **Appointments** `/appointments` | Calendar and slot management |
| **Clinic Analytics** `/clinic-analytics` | Demographics, revenue, prescriptions |
| **Settings** `/settings` | Profile, team, subscription, data export |

### As Sarah (Patient)

| Page | What You'll See |
|------|----------------|
| **Health Profile** `/health-profile` | Personal health data |
| **Family** `/family` | Sarah + daughter Layla |
| **Connections** `/connections` | Connected to Dr. Ahmed and Dr. Fatima |
| **Reminders** `/reminders` | Follow-up reminders |

---

## Troubleshooting

### Port already in use

```bash
# Kill process on port 3000
lsof -ti:3000 | xargs kill -9

# Kill process on port 5173
lsof -ti:5173 | xargs kill -9
```

### Prisma errors

```bash
# Reset database completely
cd server
npx prisma migrate reset
npm run prisma:seed
```

### API proxy not working

The Vite dev server proxies `/api/*` requests to `localhost:3000`. If API calls fail:

1. Make sure the backend is running on port 3000
2. Check `client/vite.config.js` — proxy target should be `http://localhost:3000`

### Missing environment variables

If the server crashes on startup, verify these are set in `server/.env`:
- `DATABASE_URL` — valid PostgreSQL connection string
- `JWT_SECRET` — any string, 64+ characters recommended

---

## Useful Commands

| Command | Location | Purpose |
|---------|----------|---------|
| `npm run dev` | `server/` | Start backend with hot-reload |
| `npm run dev` | `client/` | Start frontend dev server |
| `npm run build` | `client/` | Production build |
| `npm run prisma:studio` | `server/` | Visual database browser |
| `npm run prisma:seed` | `server/` | Re-seed demo data |

---

## Next Steps

- Read the [README.md](README.md) for the full feature matrix
- Read the [ARCHITECTURE.md](ARCHITECTURE.md) for technical deep-dive
- Read the [Master Plan](Master_plan_Dr-Ahmed_implementation_plan.md) for the 13-phase implementation history

---

<p align="center">
  Built with ❤️ by <strong>MicroMind</strong>
</p>
