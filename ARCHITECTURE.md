# Tebrazi — Architecture Guide

> Technical deep-dive for developers working on the Tebrazi codebase.

---

## System Overview

```
┌──────────────────────────────────────────────────────────────┐
│                        BROWSER                                │
│  React 18 (Vite) ── http://localhost:5173                    │
│                                                                │
│  ┌─────────┐  ┌───────────┐  ┌──────────────┐               │
│  │ App.jsx │→│ AppLayout │→│ Page Components│               │
│  │ (Routes)│  │ (Shell)   │  │ (35 pages)    │               │
│  └─────────┘  └───────────┘  └──────────────┘               │
│       │                                                        │
│  ┌─────────────┐   ┌──────────────────┐                      │
│  │ api.js       │   │ ClinicContext.jsx │                      │
│  │ (Axios)      │   │ (Active clinic)  │                      │
│  └──────┬──────┘   └──────────────────┘                      │
│         │  /api/* proxy (vite.config.js)                      │
├─────────┼────────────────────────────────────────────────────┤
│         ▼                                                      │
│                      EXPRESS SERVER                            │
│  http://localhost:3000                                         │
│                                                                │
│  ┌─────────────┐  ┌────────────────┐  ┌───────────────┐     │
│  │ index.js    │→│ auth middleware │→│ 24 route files │     │
│  │ (Entry)     │  │ (JWT verify)   │  │ (CRUD + logic) │     │
│  └─────────────┘  └────────────────┘  └───────┬───────┘     │
│                                                 │              │
│  ┌──────────────────────────────────────────────┼──────────┐ │
│  │                  PRISMA ORM                   │          │ │
│  │  schema.prisma (47 models, 1265 lines)       ▼          │ │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────────────┐      │ │
│  │  │ prisma.  │→│ migrate  │→│ PostgreSQL 14+    │      │ │
│  │  │ client   │  │ (DDL)    │  │ (tebrazi database) │      │ │
│  │  └──────────┘  └──────────┘  └──────────────────┘      │ │
│  └─────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

---

## Authentication Flow

```
LOGIN:
  Browser                    Server                      Database
    │                          │                            │
    ├─ POST /api/auth/login ──→│                            │
    │  { email, password }     ├── bcrypt.compare() ──────→│
    │                          │←── user record ───────────┤
    │                          ├── jwt.sign(payload) ──→ token
    │←── { token, user } ─────┤                            │
    │                          │                            │
    ├─ localStorage.setItem ──→│                            │
    │  ('token', jwt)          │                            │
    │  ('user', JSON)          │                            │

EVERY SUBSEQUENT REQUEST:
  Browser                    Server
    │                          │
    ├─ api.get('/visits') ────→│
    │  Header: Authorization:  │
    │  Bearer <jwt>            ├── authenticateJWT()
    │  Header: X-Clinic-Id:    │   jwt.verify(token)
    │  <active-clinic-uuid>    │   req.user = decoded
    │                          │   req.userId = decoded.id
    │←── { data } ────────────┤

401 RESPONSE:
  Browser                    Server
    │                          │
    │←── 401 Unauthorized ────┤
    │                          │
    ├─ api.js interceptor:     │
    │  localStorage.clear()    │
    │  redirect → /login       │
```

### Key Files

| File | Role |
|------|------|
| [`server/src/routes/auth.js`](server/src/routes/auth.js) | Login, register, profile, password reset, data export, account deletion |
| [`server/src/sdk/middleware/auth.js`](server/src/sdk/middleware/auth.js) | `authenticateJWT()` — verifies Bearer token, attaches `req.user` |
| [`client/src/services/api.js`](client/src/services/api.js) | Axios instance with token injection + 401 auto-logout |
| [`client/src/components/ProtectedRoute.jsx`](client/src/components/ProtectedRoute.jsx) | React route guard — redirects to `/login` if no token |

---

## Data Architecture

### Multi-Tenancy Model

```
Organization (tenant)
  ├── OrganizationMember[] (users linked to org)
  ├── Subscription (plan: FREE/PRO/ENTERPRISE)
  │
  ├── Clinic (owned by PhysicianProfile)
  │     ├── ClinicStaff[] (receptionist, nurse roles)
  │     ├── TimeSlot[] (scheduling)
  │     ├── Visit[] (clinical encounters)
  │     └── Appointment[]
  │
  └── User
        ├── PhysicianProfile (if PHYSICIAN)
        │     ├── licenseNumber, specialty, verified
        │     └── Clinic[] (one-to-many)
        │
        └── PatientProfile (if PATIENT)
              └── FamilySubprofile[] (SELF, CHILD, SPOUSE, PARENT)
                    ├── Allergy[]
                    ├── ChronicCondition[]
                    ├── CurrentMedication[]
                    ├── DrugInteraction[]
                    └── ScreeningRecommendation[]
```

### Key Relationships

| Relationship | Type | How It Works |
|-------------|------|--------------|
| Doctor ↔ Patient | Many-to-Many | `DoctorPatientConnection` join table with status (PENDING/ACCEPTED) |
| Visit → Prescription | One-to-Many | Visit generates prescriptions via AI SOAP extraction |
| Visit → Investigation | One-to-Many | Lab orders linked to a visit |
| Patient → Subprofile | One-to-Many | Family members share a patient account |
| Clinic → TimeSlot | One-to-Many | Scheduling configuration per day of week |

### Clinic Context Scoping

The active clinic is passed as `X-Clinic-Id` header on every API request:

```
Client:                              Server:
ClinicContext.jsx                     Route handler
  │                                    │
  ├── localStorage                     ├── req.headers['x-clinic-id']
  │   .activeClinicId                  │   used to scope queries:
  │                                    │   where: { clinicId: clinicId }
  └── api.js interceptor               │
      injects X-Clinic-Id             └── Prisma query scoped to clinic
```

---

## Frontend Architecture

### Route Tree

```
App.jsx
  │
  ├── /login ─────────── LoginScreen (public)
  ├── /signup ────────── SignupPage (public)
  ├── /forgot-password ── ForgotPasswordPage (public)
  │
  └── ProtectedRoute (requires JWT in localStorage)
       │
       └── ClinicProvider (fetches physician's clinics)
            │
            └── ManagerLayout
                 │
                 └── AppLayout (sidebar + main content)
                      │
                      ├── Sidebar.jsx (fixed, 240px)
                      │   ├── ClinicSwitcher
                      │   ├── Nav items (role-based)
                      │   ├── NotificationCenter
                      │   └── Research Mode toggle
                      │
                      └── <Outlet /> ← page renders here
                           │
                           ├── / ─────────── HomePage
                           ├── /clinics ──── ClinicsPage
                           ├── /visits ───── VisitsPage
                           ├── /visits/:id ─ VisitDetailPage
                           ├── /prescriptions PrescriptionsPage
                           ├── /connections ─ ConnectionsPage
                           ├── /appointments AppointmentsPage
                           ├── /telemedicine TelemedicinePage
                           ├── /payments ──── PaymentsPage
                           ├── /settings ──── SettingsPage
                           ├── /newsfeed ──── NewsfeedPage
                           ├── /clubs ──────── SpecialtyClubsPage
                           ├── /messages ──── MessagesPage
                           ├── /reminders ──── RemindersPage
                           ├── /clinic-analytics ClinicAnalyticsPage
                           └── ... (35 total)
```

### Component Hierarchy

```
AppLayout.jsx
  ├── State: sidebarOpen, researchMode
  ├── Mobile overlay (<768px)
  ├── Hamburger button (mobile only)
  │
  ├── Sidebar.jsx (hidden in research mode)
  │   Props: isOpen, onClose, onToggleResearch
  │   ├── Logo + branding
  │   ├── ClinicSwitcher (physician only)
  │   ├── Command search (Ctrl+K)
  │   ├── Nav sections: CLINICAL / PRACTICE / SUPPORT
  │   ├── Footer: Documentation, Campus, Research Mode
  │   └── User plate: avatar, theme, settings, logout
  │
  └── <main> (flex: 1, padding: 24px)
       └── <Outlet /> ← React Router injects active page
```

> **Critical:** Sidebar is rendered **outside** `<Outlet />` in `AppLayout.jsx`. This prevents unmounting/re-mounting during route changes, which would cause the clinic switcher to lose state and the notification center to reset.

---

## Key Design Patterns

### 1. Data Fetching Pattern

Every page follows this pattern:

```jsx
const [data, setData] = useState([]);
const [loading, setLoading] = useState(true);
const [error, setError] = useState('');

const fetchData = useCallback(async () => {
    try {
        const res = await api.get('/endpoint');
        setData(res.data);
    } catch { setError('Failed to load'); }
    finally { setLoading(false); }
}, []);

useEffect(() => { fetchData(); }, [fetchData]);
```

### 2. Role-Based Rendering

```jsx
const userType = JSON.parse(localStorage.getItem('user'))?.userType;
const isPhysician = userType === 'PHYSICIAN';

// In JSX:
{isPhysician && <PhysicianOnlyComponent />}
{!isPhysician && <PatientView />}
```

### 3. Route Registration (Server)

All routes follow the same pattern in `server/src/index.js`:

```javascript
const visitRoutes = require('./routes/visits');
app.use('/api/visits', visitRoutes);
```

### 4. Inline Styles (Page Components)

Pages use inline style objects for component-level styling:

```jsx
const styles = {
    container: { padding: '24px', maxWidth: '1200px' },
    card: { background: 'var(--bg-component)', borderRadius: '12px' }
};
```

Global styles live in `client/src/index.css` using CSS custom properties.

---

## File Naming Conventions

| Type | Convention | Example |
|------|-----------|---------|
| Pages | `*Page.jsx` | `AppointmentsPage.jsx` |
| Components | PascalCase `.jsx` | `ClinicSwitcher.jsx` |
| Routes (server) | camelCase `.js` | `healthVault.js` |
| Services | camelCase `.js` | `pdfService.js` |
| CSS | Match component name | `Sidebar.css` |
| Contexts | `*Context.jsx` | `ClinicContext.jsx` |

---

## Adding a New Feature

### Checklist (7 Steps)

#### 1. Schema Model
```prisma
// server/prisma/schema.prisma
model NewFeature {
  id        String   @id @default(cuid())
  name      String
  userId    String
  user      User     @relation(fields: [userId], references: [id])
  createdAt DateTime @default(now())
  @@map("new_features")
}
```

#### 2. Database Migration
```bash
cd server && npx prisma migrate dev --name add-new-feature
```

#### 3. API Route
```javascript
// server/src/routes/newFeature.js
const router = require('express').Router();
const { authenticateJWT } = require('../sdk/middleware/auth');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

router.get('/', authenticateJWT, async (req, res) => {
    const items = await prisma.newFeature.findMany({
        where: { userId: req.userId }
    });
    res.json(items);
});

module.exports = router;
```

#### 4. Register Route
```javascript
// server/src/index.js
const newFeatureRoutes = require('./routes/newFeature');
app.use('/api/new-feature', newFeatureRoutes);
```

#### 5. Page Component
```jsx
// client/src/pages/NewFeaturePage.jsx
import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const NewFeaturePage = () => {
    const [items, setItems] = useState([]);
    
    const fetchItems = useCallback(async () => {
        const res = await api.get('/new-feature');
        setItems(res.data);
    }, []);
    
    useEffect(() => { fetchItems(); }, [fetchItems]);
    
    return <div>...</div>;
};

export default NewFeaturePage;
```

#### 6. Add Route to App.jsx
```jsx
// client/src/App.jsx
const NewFeaturePage = lazy(() => import('./pages/NewFeaturePage'));

// Inside ProtectedRoute:
<Route path="/new-feature" element={<NewFeaturePage />} />
```

#### 7. Add to Sidebar
```jsx
// client/src/components/Sidebar.jsx
// Add to the appropriate nav section:
{ icon: Star, label: 'New Feature', path: '/new-feature' }
```

---

## Environment & Ports

| Service | Port | Config |
|---------|------|--------|
| Frontend (Vite) | 5173 | `client/vite.config.js` |
| Backend (Express) | 3000 | `server/.env` → `PORT` |
| PostgreSQL | 5432 | `server/.env` → `DATABASE_URL` |
| Prisma Studio | 5555 | `npm run prisma:studio` |
| API Proxy | 5173 → 3000 | `vite.config.js` → `server.proxy` |

---

## Related Documentation

| Document | Purpose |
|----------|---------|
| [README.md](README.md) | Project overview, full feature matrix |
| [QUICK_START.md](QUICK_START.md) | 5-minute setup guide |
| [Master Plan](Master_plan_Dr-Ahmed_implementation_plan.md) | 13-phase implementation history |
| [Base Design](tebrazi_base_implementation_plan.md) | Original application design spec |

---

<p align="center">
  Built with ❤️ by <strong>MicroMind</strong>
</p>
