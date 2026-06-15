# Tebrazi — Physician Pages V1 · Master Plan

> **Document Role:** This is the **master reference** for the Physician Pages V1 initiative. Each phase has its own dedicated implementation plan with execution-ready detail. This document serves as the index, traceability matrix, and dependency map.
>
> **Persona:** Dr. Ahmed Hassan — Private clinic physician, Cairo, Egypt
> **Scope:** All Must-Have + Should-Have features, plus Nice-to-Have G7, H4, K6. Feature B4 excluded.

---

## Executive Summary

| Metric | Value |
|--------|-------|
| **Total Features in Scope** | 83 (42 done + 41 to build/harden) |
| **Features Requiring Work** | 41 |
| **Phases** | 14 (Phase 0–13) |
| **New Files** | ~53 |
| **Modified Files** | ~40 |
| **Estimated Effort** | ~30 working days |

---

## Phase Index

| Phase | Focus Page | Features | Status | Dedicated Plan |
|-------|-----------|----------|--------|---------------|
| **0** | Foundation (Schema + Backend) | 11 new models, 6 services, 6 routes, seeds | ✅ Implemented | `phase_0_foundation.md` |
| **1** | SignupPage | A2, A4, A5 | ✅ Implemented | `phase_1_onboarding.md` |
| **2** | ClinicsPage / ClinicDetailPage | B6, B7 | ✅ Implemented | `phase_2_clinics.md` |
| **3** | PatientProfilePage / ConnectionsPage | C7, C8 | ✅ Implemented | `phase_3_patients.md` |
| **4** | VisitsPage / VisitDetailPage | D8, D9, F6 | ✅ Implemented | `phase_4_visits.md` |
| **5** | PrescriptionsPage | E6, E8, E9 | ✅ Implemented | `phase_5_prescriptions.md` |
| **6** | AppointmentsPage + Dashboard widget | G1–G4, G6–G8 | ✅ Implemented | `phase_6_appointments.md` |
| **7** | TelemedicinePage | H1, H4 | ✅ Implemented | `phase_7_telemedicine.md` |
| **8** | PaymentsPage | I1, I2, I5, I7 | ✅ Implemented | `phase_8_payments.md` |
| **9** | NotificationCenter + MessagesPage | K2–K6 | ✅ Implemented | `phase_9_notifications.md` |
| **10** | ClinicAnalyticsPage + Dashboard | J3, J4, J6 | ✅ Implemented | `phase_10_analytics.md` |
| **11** | NewsfeedPage + ClinicalResearchPage | L1–L6 | ✅ Implemented | `phase_11_community.md` |
| **12** | SettingsPage | M5, M6 | ✅ Implemented | `phase_12_settings.md` |
| **13** | Cross-Cutting (All Pages) | N1, N2, N4, N5 | ✅ Implemented | `phase_13_mobile.md` |

---

## Feature Traceability Matrix

> Every feature in scope, mapped to its phase assignment, priority, and current status.

### Category A: Onboarding & Identity

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| A1 | Physician Registration | Must-Have | ✅ Done | — |
| A2 | License Verification | Must-Have | ✅ Done | **1** |
| A3 | Physician Profile | Must-Have | ✅ Done | — |
| A4 | Professional Badge | Should-Have | ✅ Done | **1** |
| A5 | Specialty Selection | Should-Have | ✅ Done | **1** |

### Category B: Clinic Management

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| B1 | Create Clinic | Must-Have | ✅ Done | — |
| B2 | Multi-Clinic Support | Must-Have | ✅ Done | — |
| B3 | Working Hours | Must-Have | ✅ Done | — |
| B4 | ~~Clinic Branding~~ | — | EXCLUDED | — |
| B5 | Staff Invitation | Must-Have | ✅ Done | — |
| B6 | Staff Permission Matrix | Should-Have | ✅ Done | **2** |
| B7 | Clinic Switcher | Must-Have | ✅ Done | **2** |
| B8 | Clinic Deactivation | Should-Have | ✅ Done | — |

### Category C: Patient Management

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| C1 | Patient Connection | Must-Have | ✅ Done | — |
| C2 | Patient Search | Must-Have | ✅ Done | — |
| C3 | Patient Profile View | Must-Have | ✅ Done | — |
| C4 | Patient History | Must-Have | ✅ Done | — |
| C5 | Patient File Quick-Create | Must-Have | ✅ Done | — |
| C6 | Connected Patients List | Must-Have | ✅ Done | — |
| C7 | Patient Notes (Pinned) | Should-Have | ✅ Done | **3** |
| C8 | Patient Tags / Labels | Should-Have | ✅ Done | **3** |

### Category D: Clinical Documentation

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| D1 | Start New Visit | Must-Have | ✅ Done | — |
| D2 | Voice Recording | Must-Have | ✅ Done | — |
| D3 | AI Transcription | Must-Have | ✅ Done | — |
| D4 | AI SOAP Generation | Must-Have | ✅ Done | — |
| D5 | Manual Text Entry | Must-Have | ✅ Done | — |
| D6 | SOAP Review & Edit | Must-Have | ✅ Done | — |
| D7 | Chief Complaint | Must-Have | ✅ Done | — |
| D8 | Diagnosis Coding (ICD) | Should-Have | ✅ Done | **4** |
| D9 | Visit Templates | Should-Have | ✅ Done | **4** |
| D10 | Visit Status Workflow | Must-Have | ✅ Done | — |
| D11 | Follow-Up Scheduling | Must-Have | ✅ Done | — |
| D12 | Visit History (Full List) | Must-Have | ✅ Done | — |

### Category E: Prescription Management

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| E1 | Auto Rx Extraction | Must-Have | ✅ Done | — |
| E2 | Rx Formatting | Must-Have | ✅ Done | — |
| E3 | Drug Interaction Check | Must-Have | ✅ Done | — |
| E4 | Rx Confirm & Sign | Must-Have | ✅ Done | — |
| E5 | Send Rx to Patient | Must-Have | ✅ Done | — |
| E6 | Rx PDF Branding | Must-Have | ✅ Done | **5** |
| E7 | Rx History per Patient | Must-Have | ✅ Done | — |
| E8 | Drug Database / Autocomplete | Should-Have | ✅ Done | **5** |
| E9 | Rx Favorites / Quick-Pick | Should-Have | ✅ Done | **5** |

### Category F: Investigations & Lab Orders

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| F1 | Create Investigation | Must-Have | ✅ Done | — |
| F2 | Investigation Types | Must-Have | ✅ Done | — |
| F3 | Status Tracking | Must-Have | ✅ Done | — |
| F4 | Result Upload | Must-Have | ✅ Done | — |
| F5 | Result Review | Must-Have | ✅ Done | — |
| F6 | Investigation Templates | Should-Have | ✅ Done | **4** |

### Category G: Appointment & Scheduling

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| G1 | Time Slot Configuration | Must-Have | ✅ Done | **6** |
| G2 | Appointment Calendar | Must-Have | ✅ Done | **6** |
| G3 | Patient Booking | Must-Have | ✅ Done | **6** |
| G4 | Walk-In Queue | Should-Have | ✅ Done | **6** |
| G5 | No-Show Tracking | Should-Have | ✅ Done | — |
| G6 | Appointment Reminders | Should-Have | ✅ Done | **6** |
| G7 | Recurring Appointments | **NTH→IN** | ✅ Done | **6** |
| G8 | Today's Schedule Widget | Must-Have | ✅ Done | **6** |

### Category H: Telemedicine

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| H1 | Video Consultation | Must-Have | ✅ Done | **7** |
| H2 | In-Call SOAP Notes | Should-Have | ✅ Done | — |
| H3 | Post-Call Summary | Should-Have | ✅ Done | — |
| H4 | Virtual Waiting Room | **NTH→IN** | ✅ Done | **7** |

### Category I: Payments & Revenue

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| I1 | Consultation Fee | Must-Have | ✅ Done | **8** |
| I2 | Payment Collection | Must-Have | ✅ Done | **8** |
| I3 | Invoice Generation | Must-Have | ✅ Done | — |
| I4 | Payment History | Must-Have | ✅ Done | — |
| I5 | Revenue Dashboard | Should-Have | ✅ Done | **8** |
| I6 | Refund Processing | Should-Have | ✅ Done | — |
| I7 | Egypt-Specific Payments | Must-Have | ✅ Done | **8** |

### Category J: Analytics & Insights

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| J1 | Daily Dashboard | Must-Have | ✅ Done | — |
| J2 | Date-Range Analytics | Must-Have | ✅ Done | — |
| J3 | Patient Demographics | Should-Have | ✅ Done | **10** |
| J4 | Revenue Analytics | Should-Have | ✅ Done | **10** |
| J5 | AI Report Bot | Should-Have | ✅ Done | — |
| J6 | Prescription Analytics | Should-Have | ✅ Done | **10** |

### Category K: Communication & Notifications

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| K1 | Visit Summary to Patient | Must-Have | ✅ Done | — |
| K2 | In-App Notification Center | Must-Have | ✅ Done | **9** |
| K3 | Follow-Up Reminders | Should-Have | ✅ Done | **9** |
| K4 | Patient Messages | Should-Have | ✅ Done | **9** |
| K5 | Email Notifications | Should-Have | ✅ Done | **9** |
| K6 | Push Notifications | **NTH→IN** | ✅ Done | **9** |

### Category L: Professional Community & Knowledge

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| L1 | Physician Newsfeed | Must-Have | ✅ Done | **11** |
| L2 | Article Comments | Should-Have | ✅ Done | **11** |
| L3 | Specialty Clubs | Should-Have | ✅ Done | **11** |
| L4 | CME Integration | Should-Have | ✅ Done | **11** |
| L5 | Clinical Research Tools | Must-Have | ✅ Done | **11** |
| L6 | Case Study Export | Should-Have | ✅ Done | **11** |

### Category M: Settings & Administration

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| M1 | Profile Management | Must-Have | ✅ Done | — |
| M2 | Theme / Appearance | Must-Have | ✅ Done | — |
| M3 | Subscription Management | Must-Have | ✅ Done | — |
| M4 | Team Management | Must-Have | ✅ Done | — |
| M5 | Data Export | Should-Have | ✅ Done | **12** |
| M6 | Account Deletion | Should-Have | ✅ Done | **12** |

### Category N: Mobile & Anywhere Access

| ID | Feature | Priority | Status | Phase |
|----|---------|----------|--------|-------|
| N1 | Responsive Web App | Must-Have | ✅ Done | **13** |
| N2 | PWA Support | Should-Have | ✅ Done | **13** |
| N3 | Remote Record Access | Must-Have | ✅ Done | — |
| N4 | Cross-Device Session | Must-Have | ✅ Done | **13** |
| N5 | At-Home Research Mode | Should-Have | ✅ Done | **13** |

---

## Phase Dependency Graph

```mermaid
graph TD
    P0[Phase 0: Foundation] --> P1[Phase 1: Onboarding]
    P0 --> P2[Phase 2: Clinics]
    P0 --> P3[Phase 3: Patients]
    P0 --> P4[Phase 4: Visits]
    P0 --> P5[Phase 5: Prescriptions]
    P0 --> P6[Phase 6: Appointments]
    P0 --> P7[Phase 7: Telemedicine]
    P0 --> P8[Phase 8: Payments]
    P0 --> P9[Phase 9: Notifications]

    P3 --> P11[Phase 11: Community]
    P4 --> P11
    P6 --> P9
    P8 --> P10[Phase 10: Analytics]
    P4 --> P10
    P9 --> P13[Phase 13: Mobile]
    P10 --> P12[Phase 12: Settings]
    P11 --> P12

    style P0 fill:#1e3a5f,stroke:#d4a853,color:#fff
    style P9 fill:#5c2d2d,stroke:#d4a853,color:#fff
    style P13 fill:#2d5c2d,stroke:#d4a853,color:#fff
```

**Key Constraints:**
- Phase 0 must complete before all other phases
- Phases 1–8 can be executed in parallel after Phase 0
- Phases 9, 10 have dependencies on earlier phases
- Phases 12, 13 are finalization phases

---

## Effort Timeline

| Week | Phases | Focus |
|------|--------|-------|
| **Week 1** | Phase 0 | Foundation: schema, services, seeds |
| **Week 2** | Phases 1, 2, 3 | Core identity + clinic + patient management |
| **Week 3** | Phases 4, 5 | Clinical documentation + prescriptions |
| **Week 4** | Phases 6, 7 | Scheduling + telemedicine |
| **Week 5** | Phases 8, 9 | Payments + notifications |
| **Week 6** | Phases 10, 11, 12, 13 | Analytics, community, settings, polish |

---

## How to Use This Master Plan

1. **Before starting a phase**, read the dedicated `phase_X_*.md` file for full execution details
2. **Each phase plan** includes: exact files, exact code snippets, acceptance criteria, and verification steps
3. **Cross-reference** the Feature Traceability Matrix above to ensure no feature is missed
4. **Update this master plan** status column as phases complete (🔲 → 🟡 → ✅)

---

> [!NOTE]
> **Legend:** ✅ Done = No work needed | ⚠️ = Scaffolded/needs hardening | ❌ = Not implemented | **NTH→IN** = Nice-to-Have promoted into scope
