# Master Plan — Sarah (Patient) Implementation Plan

> **Patient-first healthcare experience** — transforming Tebrazi from a physician tool into a connected health platform where patients actively manage their health, family health, and doctor relationships.

---

## Persona: Sarah (Patient)

| Attribute | Details |
|-----------|---------|
| **Name** | Sarah Al-Rashidi |
| **Age** | 32 years old |
| **Role** | Patient, Family Health Manager |
| **Location** | Cairo, Egypt |
| **Family** | Daughter Layla (5), manages mother's medications |
| **Doctors** | Dr. Ahmed (Cardiology), Dr. Fatima (Family Medicine) |
| **Primary Need** | Central health record, family management, visit summaries, medication tracking |
| **Pain Points** | Scattered records across doctors, no medication overview, paper prescriptions, no proactive health alerts |

---

## Current State vs. Target State

### Gap Analysis

| Area | Current State | Target State | Gap |
|------|--------------|--------------|-----|
| **Dashboard** | Generic KPI cards (Total Users, Active Sessions) — physician-oriented | Patient health summary: upcoming follow-ups, active meds, unread summaries, alerts | 🔴 Major |
| **Health Profile** | Basic profile editing (DOB, blood type, allergies) | Rich profile with health score, vitals tracking, emergency card, QR share | 🟡 Medium |
| **Visit History** | Shared page with physician — shows all visits | Patient-specific inbox: visit summaries received from doctors, with read/unread status | 🔴 Major |
| **Family** | CRUD subprofiles with health data | Family health hub with per-member dashboards, profile switcher, consolidated medications | 🟡 Medium |
| **Doctor Discovery** | Connection page (shared) — accept/reject | Doctor search by specialty/location, profiles, ratings, clinic details, invite flow | 🔴 Major |
| **Health Chat** | No patient-facing AI chat | Conversational agent querying patient's health records | 🔴 Major |
| **Drug Interactions** | Exists in schema but no patient-facing UI | Active alert dashboard per profile, acknowledge/act on alerts | 🔴 Major |
| **Screenings** | Exists in schema but no patient-facing UI | AI-recommended screenings with complete/dismiss actions | 🔴 Major |
| **Appointments** | Shared page — designed for physician slot management | Patient booking flow: search doctor → pick slot → confirm → reminders | 🟡 Medium |
| **Notifications** | Works but physician-centric | Patient-specific: visit summary received, prescription ready, reminder due | 🟢 Minor |

---

## Phase Overview (10 Phases)

| Phase | Focus Area | Features | Priority | Status |
|-------|-----------|----------|----------|--------|
| **P1** | Patient Dashboard Redesign | PA1–PA5 | 🔴 Must-Have | ✅ Done |
| **P2** | Health Profile Enhancement | PB1–PB6 | 🔴 Must-Have | ✅ Done |
| **P3** | Visit Inbox & Summaries | PC1–PC5 | 🔴 Must-Have | ✅ Done |
| **P4** | Family Health Hub | PD1–PD6 | 🔴 Must-Have | ✅ Done |
| **P5** | Doctor Search & Discovery | PE1–PE5 | 🔴 Must-Have | ✅ Done |
| **P6** | Health Chat AI | PF1–PF4 | 🟡 Should-Have | ✅ Done |
| **P7** | Drug Interactions & Screenings | PG1–PG6 | 🟡 Should-Have | ✅ Done |
| **P8** | Appointment Booking UX | PH1–PH5 | 🟡 Should-Have | ✅ Done |
| **P9** | Patient Notifications & Reminders | PI1–PI5 | 🟡 Should-Have | ✅ Done |
| **P10** | Patient Settings & Onboarding | PJ1–PJ5 | 🟢 Nice-to-Have | ✅ Done |

---

## Feature Traceability Matrix

### Category PA: Patient Dashboard

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| PA1 | Health Summary Cards (active meds count, upcoming follow-ups, unread summaries) | Must-Have | 🔲 | **P1** |
| PA2 | Upcoming Appointments Widget | Must-Have | 🔲 | **P1** |
| PA3 | Active Medications Widget (across all doctors) | Must-Have | 🔲 | **P1** |
| PA4 | Recent Visit Summaries Feed | Must-Have | 🔲 | **P1** |
| PA5 | Quick Actions (Book appointment, Upload document, Message doctor, View prescriptions) | Must-Have | 🔲 | **P1** |

### Category PB: Health Profile

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| PB1 | Enhanced Profile View (vitals, health score visualization) | Must-Have | 🔲 | **P2** |
| PB2 | Allergy Management (add/edit/delete with severity indicators) | Must-Have | 🔲 | **P2** |
| PB3 | Chronic Conditions Tracker (active/resolved, with timeline) | Must-Have | 🔲 | **P2** |
| PB4 | Current Medications Overview (consolidated across all doctors) | Must-Have | 🔲 | **P2** |
| PB5 | Emergency Medical Card (QR-shareable one-page summary) | Should-Have | 🔲 | **P2** |
| PB6 | Health Documents Upload & Categorization | Must-Have | 🔲 | **P2** |

### Category PC: Visit Inbox & Summaries

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| PC1 | Patient Visit Inbox (list of visit summaries from doctors) | Must-Have | 🔲 | **P3** |
| PC2 | Visit Summary Detail View (SOAP note, diagnosis, Rx, investigations) | Must-Have | 🔲 | **P3** |
| PC3 | Read/Unread Status for visit summaries | Must-Have | 🔲 | **P3** |
| PC4 | Download Prescription PDF from visit summary | Must-Have | 🔲 | **P3** |
| PC5 | Investigation Status Tracking (view ordered labs, upload results) | Must-Have | 🔲 | **P3** |

### Category PD: Family Health Hub

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| PD1 | Family Dashboard (grid of family members with health snapshot) | Must-Have | 🔲 | **P4** |
| PD2 | Profile Switcher (one-tap context switch between family members) | Must-Have | 🔲 | **P4** |
| PD3 | Per-Member Health Summary (allergies, meds, conditions, last visit) | Must-Have | 🔲 | **P4** |
| PD4 | Per-Member Doctor Connections (independent doctor lists) | Should-Have | 🔲 | **P4** |
| PD5 | Family Medications Consolidated View | Should-Have | 🔲 | **P4** |
| PD6 | Add Family Member Onboarding Flow (guided wizard) | Must-Have | 🔲 | **P4** |

### Category PE: Doctor Search & Discovery

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| PE1 | Doctor Search (by name, specialty, city) | Must-Have | 🔲 | **P5** |
| PE2 | Doctor Profile Card (specialty, clinic, working hours, verified badge) | Must-Have | 🔲 | **P5** |
| PE3 | Send Connection Request to Doctor | Must-Have | 🔲 | **P5** |
| PE4 | My Doctors List (connected doctors with clinic info) | Must-Have | 🔲 | **P5** |
| PE5 | Doctor Availability Preview (show next available slot) | Should-Have | 🔲 | **P5** |

### Category PF: Health Chat AI

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| PF1 | Health Chat Interface (conversational UI) | Should-Have | 🔲 | **P6** |
| PF2 | Query Patient Health Records via Natural Language | Should-Have | 🔲 | **P6** |
| PF3 | Medication Lookup ("What did Dr. Ahmed prescribe?") | Should-Have | 🔲 | **P6** |
| PF4 | Health Summary Generation ("Give me a summary for my next doctor visit") | Should-Have | 🔲 | **P6** |

### Category PG: Drug Interactions & Screenings

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| PG1 | Drug Interaction Alert Dashboard | Should-Have | 🔲 | **P7** |
| PG2 | Per-Profile Interaction Monitoring | Should-Have | 🔲 | **P7** |
| PG3 | Acknowledge/Act on Interaction Alerts | Should-Have | 🔲 | **P7** |
| PG4 | Screening Recommendations Page | Should-Have | 🔲 | **P7** |
| PG5 | Complete/Dismiss Screening Actions | Should-Have | 🔲 | **P7** |
| PG6 | Proactive Health Alerts (age/gender-based) | Nice-to-Have | 🔲 | **P7** |

### Category PH: Appointment Booking UX

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| PH1 | Patient-Side Booking Flow (select doctor → pick date → pick slot → confirm) | Should-Have | 🔲 | **P8** |
| PH2 | Upcoming Appointments View (calendar or list) | Should-Have | 🔲 | **P8** |
| PH3 | Cancel/Reschedule Appointment | Should-Have | 🔲 | **P8** |
| PH4 | Appointment Reminders (push + in-app) | Should-Have | 🔲 | **P8** |
| PH5 | Join Telemedicine from Appointment Card | Should-Have | 🔲 | **P8** |

### Category PI: Patient Notifications & Reminders

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| PI1 | Visit Summary Received Notification | Should-Have | 🔲 | **P9** |
| PI2 | Prescription Ready Notification | Should-Have | 🔲 | **P9** |
| PI3 | Medication Reminder Alerts | Should-Have | 🔲 | **P9** |
| PI4 | Follow-Up Reminder from Doctor | Should-Have | 🔲 | **P9** |
| PI5 | Family Member Health Alert (for managed profiles) | Nice-to-Have | 🔲 | **P9** |

### Category PJ: Patient Settings & Onboarding

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| PJ1 | Patient Onboarding Wizard (post-signup guided flow) | Nice-to-Have | 🔲 | **P10** |
| PJ2 | Privacy Controls (who can see my records) | Nice-to-Have | 🔲 | **P10** |
| PJ3 | Notification Preferences (per-channel toggles) | Nice-to-Have | 🔲 | **P10** |
| PJ4 | Language & Accessibility Settings | Nice-to-Have | 🔲 | **P10** |
| PJ5 | Data Export (patient-side — download all my health data) | Nice-to-Have | 🔲 | **P10** |

---

## Phase Dependency Graph

```mermaid
graph TD
    P1["P1: Dashboard"] --> P3["P3: Visit Inbox"]
    P1 --> P4["P4: Family Hub"]
    P2["P2: Health Profile"] --> P4
    P2 --> P7["P7: Drug Interactions"]
    P3 --> P9["P9: Notifications"]
    P5["P5: Doctor Search"] --> P8["P8: Appointment Booking"]
    P6["P6: Health Chat"] --> P7
    P4 --> P7
    P8 --> P9
    P10["P10: Settings"] --> P9
    
    style P1 fill:#8B0000,stroke:#d4a853,color:#fff
    style P2 fill:#8B0000,stroke:#d4a853,color:#fff
    style P3 fill:#8B0000,stroke:#d4a853,color:#fff
    style P4 fill:#8B0000,stroke:#d4a853,color:#fff
    style P5 fill:#8B0000,stroke:#d4a853,color:#fff
    style P6 fill:#8B4513,stroke:#d4a853,color:#fff
    style P7 fill:#8B4513,stroke:#d4a853,color:#fff
    style P8 fill:#8B4513,stroke:#d4a853,color:#fff
    style P9 fill:#8B4513,stroke:#d4a853,color:#fff
    style P10 fill:#2d5c2d,stroke:#d4a853,color:#fff
```

**Key Constraints:**
- Phases 1–2 are foundation and must complete first
- Phases 3–5 can run in parallel after P1–P2
- Phases 6–8 depend on earlier phases
- Phases 9–10 are finalization phases

---

## Effort Timeline

| Week | Phases | Focus |
|------|--------|-------|
| **Week 1** | P1, P2 | Patient Dashboard + Health Profile |
| **Week 2** | P3, P4 | Visit Inbox + Family Hub |
| **Week 3** | P5, P6 | Doctor Discovery + Health Chat |
| **Week 4** | P7, P8 | Drug Intelligence + Appointment Booking |
| **Week 5** | P9, P10 | Notifications + Settings & Polish |

---

## Implementation Approach

### Backend Impact (per phase)

| Phase | New Routes | Schema Changes | Seed Updates |
|-------|-----------|----------------|-------------|
| P1 | `/api/patients/dashboard` | None | None |
| P2 | Enhanced `/api/patients/profile` | Possible vitals fields | Sarah health data |
| P3 | `/api/visits/inbox`, `/api/visits/:id/read` | `readAt` field on visit | Sample summaries |
| P4 | Enhanced `/api/patients/family` | None | Family health data |
| P5 | `/api/connections/search-doctors` | None | More physician profiles |
| P6 | `/api/ai-health/chat` | None | None |
| P7 | `/api/ai-health/interactions`, `/api/ai-health/screenings` | None (models exist) | Sample alerts |
| P8 | Enhanced `/api/appointments/book` | None | Sample slots |
| P9 | Enhanced `/api/notifications` | Notification types | Sample notifications |
| P10 | Enhanced `/api/auth/profile` | Preferences JSON | None |

### Frontend Impact (per phase)

| Phase | Pages Modified/Created | Components |
|-------|----------------------|------------|
| P1 | `HomePage.jsx` (rewrite for patient view) | `PatientDashboard`, health widgets |
| P2 | `PatientProfilePage.jsx` (enhance) | `EmergencyCard`, `VitalsWidget` |
| P3 | **NEW:** `VisitInboxPage.jsx` | `VisitSummaryCard`, `InboxItem` |
| P4 | `FamilyPage.jsx` (enhance) | `FamilyProfileSwitcher`, `MemberDashboard` |
| P5 | `ConnectionsPage.jsx` (patient view) | `DoctorSearchCard`, `DoctorProfile` |
| P6 | **NEW:** `HealthChatPage.jsx` | Reuse `AIAgentChat` with patient context |
| P7 | **NEW:** `DrugInteractionsPage.jsx`, `ScreeningsPage.jsx` | `InteractionAlert`, `ScreeningCard` |
| P8 | `AppointmentsPage.jsx` (patient view enhance) | `BookingWizard`, `SlotPicker` |
| P9 | Enhanced `NotificationCenter` | Patient notification types |
| P10 | `SettingsPage.jsx` (patient tabs) | `OnboardingWizard` |

---

## How to Use This Master Plan

1. **Before starting a phase**, request a dedicated `phase_PX_*.md` implementation plan
2. **Each phase plan** will include: exact files, code snippets, acceptance criteria, verification steps
3. **Cross-reference** the Feature Traceability Matrix above to ensure no feature is missed
4. **Update this master plan** status column as phases complete (🔲 → 🟡 → ✅)

---

> [!NOTE]
> **Legend:** 🔲 = Not Started | 🟡 = In Progress | ✅ = Done | 🔴 = Must-Have | 🟡 = Should-Have | 🟢 = Nice-to-Have

> [!IMPORTANT]
> **Key Design Principle:** Patient pages should reuse existing backend routes where possible (visits, prescriptions, appointments) but present them with a **patient-centric UX** — meaning read-only summaries, simplified navigation, and health-focused framing instead of clinical framing.
