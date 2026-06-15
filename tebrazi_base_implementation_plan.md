# Tebrazi — Complete Application Design (Phase 1)

> **Physician-first healthcare infrastructure platform** connecting doctors and patients through a social graph model. Phase 1 focuses on the core doctor-patient loop: clinic management, voice/text visit documentation, SOAP note generation, prescription extraction, patient health profiles, family subprofiles, and AI-powered health intelligence.

---

## 1. Business Goals, Objectives & ICP

### Vision
Become the digital infrastructure layer for connected medicine across the MENA region — starting with private clinics.

### Phase 1 Objectives (Months 1–9)
1. **Launch doctor-patient connection loop** — physicians create clinics, invite patients, document visits
2. **Automate clinical documentation** — voice/text → structured SOAP notes via AI
3. **Extract prescriptions automatically** — from SOAP Plan → formatted Rx with interaction checks
4. **Build patient health vault** — unified timeline of visits, prescriptions, labs, documents
5. **Enable family health management** — subprofiles for spouse, children, elderly parents
6. **Deliver AI health intelligence** — drug interaction monitoring, conversational health assistant, screening recommendations

### Target Users (ICP)

| Persona | Description | Primary Need |
|---------|-------------|-------------|
| **Dr. Ahmed** (Physician) | Private clinic owner, 30–55 yrs, sees 20+ patients/day | Reduce documentation time, structured records |
| **Reception Staff** | Clinic front desk, creates patient files | Quick patient registration, file prep for doctor |
| **Sarah** (Patient) | 25–50 yrs, visits multiple doctors | Central health record, family management |
| **Family Manager** | Parent managing health of children/spouse/elderly | Unified view of family health across doctors |

### Geographic Focus
- **Primary:** Gulf states (UAE, Saudi Arabia, Kuwait)
- **Secondary:** Egypt, Jordan, Lebanon
- **Languages:** Arabic (RTL), English — with existing FR/DE/SW support from the base template

---

## 2. Full Feature List

### Functional Features — Phase 1

#### 🏥 Physician & Clinic Management
| # | Feature | Description |
|---|---------|-------------|
| F1 | Physician Sign-Up | Separate registration with license number, specialty, verification |
| F2 | Clinic Profile Creation | Name, location, hours, specialty, contact details, branding |
| F3 | Multi-Clinic Support | Doctor manages multiple clinics under one account |
| F4 | Staff Role Assignment | Invite receptionist/assistant with role-based permissions |
| F5 | Patient File Creation | Receptionist creates patient profiles upon arrival |
| F6 | Doctor-Patient Connection | Social graph: send/accept connection requests |
| F7 | Clinic Inbox | Notifications for connection requests, new uploads, etc. |

#### 📝 Clinical Documentation
| # | Feature | Description |
|---|---------|-------------|
| F8 | Voice Recording | Doctor speaks during/after consultation; audio captured |
| F9 | AI Transcription | Voice → text with medical terminology correction |
| F10 | AI SOAP Note Generation | Unstructured text → structured Subjective/Objective/Assessment/Plan |
| F11 | Manual Text Entry | Type notes directly if preferred |
| F12 | SOAP Note Review & Edit | Doctor reviews, edits, confirms the generated note |
| F13 | Visit History | Chronological list of all visits per patient with full SOAP notes |

#### 💊 Prescription Management
| # | Feature | Description |
|---|---------|-------------|
| F14 | Auto Prescription Extraction | Extract medications from SOAP Plan section |
| F15 | Prescription Formatting | Drug name, dosage, frequency, duration, instructions |
| F16 | Drug Interaction Check | Cross-check against patient's full medication list across all doctors |
| F17 | Digital Prescription Card | Branded PDF/view with doctor signature, clinic info |
| F18 | Prescription Sharing | Auto-sent to connected patient's profile |

#### 🧑‍⚕️ Patient Profile & Health Vault
| # | Feature | Description |
|---|---------|-------------|
| F19 | Patient Sign-Up | Name, DOB, gender, phone (OTP), basic health info |
| F20 | Health Profile | Blood type, allergies, chronic conditions, current meds |
| F21 | My Doctors List | Social graph: connect with doctors on platform; add manual entries for offline doctors |
| F22 | Health Timeline | Chronological view of visits, prescriptions, labs, documents |
| F23 | Document Upload | Upload lab results, scans, old prescriptions, vaccination records |
| F24 | Visit Summary Inbox | Receive structured summaries from doctor visits |

#### 👨‍👩‍👧‍👦 Family Health Management
| # | Feature | Description |
|---|---------|-------------|
| F25 | Family Subprofiles | Create profiles for spouse, children, elderly parents |
| F26 | Per-Subprofile Doctors | Each family member has independent doctor connections |
| F27 | Profile Switcher | One-tap switching between family member profiles |
| F28 | Cross-Profile Drug Monitoring | AI monitors each subprofile independently |

#### 🤖 AI Health Intelligence
| # | Feature | Description |
|---|---------|-------------|
| F29 | Drug Interaction Agent | Monitors all medications across all doctors per profile |
| F30 | Conversational Health Agent | Patient asks natural language questions about their records |
| F31 | Screening Recommendation Agent | Proactive health screening suggestions based on profile |

#### 📊 Clinic Analytics
| # | Feature | Description |
|---|---------|-------------|
| F32 | Daily Dashboard | Patients seen today, new vs follow-up, pending labs |
| F33 | Date Range Analytics | Volume trends, common diagnoses, prescription patterns |

### Non-Functional Requirements
| # | Requirement | Target |
|---|-------------|--------|
| NF1 | RTL Support | Full Arabic RTL with i18n (5 locales) |
| NF2 | Multi-Tenancy | Organization-scoped data isolation |
| NF3 | Dark/Light Mode | Executive Gold V4 theme with CSS variables |
| NF4 | Mobile Responsive | Touch-friendly for clinic iPad/tablet use |
| NF5 | HIPAA-Aware Security | JWT auth, role-based access, encrypted storage |
| NF6 | Offline Banner | Connection status indicator (already in base) |
| NF7 | Performance | Lazy-loaded routes, optimistic UI updates |

---

## 3. User Flows & Key Screens

### Flow 1: Physician Onboarding
```
Sign Up → Verify OTP → Create Clinic Profile → Invite Staff → Ready
```

### Flow 2: Patient Onboarding
```
Sign Up → Verify OTP → Build Health Profile → Search & Add Doctor → Connected
```

### Flow 3: Clinical Visit (Core Loop)
```
Receptionist creates patient file → Doctor opens patient record
→ Doctor records visit (voice/text) → AI generates SOAP note
→ Doctor reviews & confirms → Prescription auto-extracted
→ Drug interaction check → Visit summary sent to patient
```

### Flow 4: Patient Receives Visit Summary
```
Notification → Open Visit Summary → View Diagnosis + SOAP + Rx
→ View Investigation Requests → Upload Lab Results → Timeline Updated
```

### Flow 5: Family Health Management
```
Patient → Add Family Member → Create Subprofile
→ Add Doctors per Subprofile → Switch Profiles → Independent Timelines
```

### Flow 6: AI Health Chat
```
Patient opens AI Chat → Asks: "What did Dr. Ahmed prescribe?"
→ AI queries patient's health records → Returns structured answer
```

---

## 4. Database ERD — Prisma Models

> [!IMPORTANT]
> The base template already provides: `Organization`, `OrganizationMember`, `Subscription`, `Invitation`, `User`, `Session`, `PasswordResetToken`, `Dashboard`, `Report`, `Document`, `ChatHistory`, and their enums. The models below are **Tebrazi-specific additions**.

### New Enums

```prisma
enum UserType {
  PHYSICIAN
  PATIENT
  RECEPTIONIST
  STAFF
}

enum Gender {
  MALE
  FEMALE
  OTHER
}

enum ConnectionStatus {
  PENDING
  ACCEPTED
  REJECTED
  REMOVED
}

enum VisitStatus {
  IN_PROGRESS
  COMPLETED
  CANCELLED
}

enum PrescriptionStatus {
  DRAFT
  CONFIRMED
  SENT
  DISPENSED
}

enum InvestigationStatus {
  REQUESTED
  IN_PROGRESS
  COMPLETED
  CANCELLED
}

enum InteractionSeverity {
  LOW
  MODERATE
  HIGH
  CRITICAL
}

enum ScreeningPriority {
  ROUTINE
  RECOMMENDED
  URGENT
}

enum SubprofileRelation {
  SELF
  SPOUSE
  CHILD
  PARENT
  SIBLING
  OTHER
}
```

### New Models

```prisma
// ============================================================================
// TEBRAZI — PHYSICIAN & CLINIC
// ============================================================================

model PhysicianProfile {
  id                String    @id @default(uuid())
  userId            String    @unique
  licenseNumber     String
  specialty         String
  qualifications    String?
  bio               String?   @db.Text
  yearsOfExperience Int?
  verified          Boolean   @default(false)
  verifiedAt        DateTime?
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt

  user              User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  clinics           Clinic[]
  visits            Visit[]
  prescriptions     Prescription[]

  @@index([userId])
  @@index([specialty])
  @@map("physician_profiles")
}

model Clinic {
  id                String   @id @default(uuid())
  organizationId    String
  physicianId       String
  name              String
  address           String?
  city              String?
  country           String?
  phone             String?
  email             String?
  workingHours      Json?    // { mon: { from: "09:00", to: "17:00" }, ... }
  specialty         String?
  logo              String?
  isActive          Boolean  @default(true)
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  organization      Organization    @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  physician         PhysicianProfile @relation(fields: [physicianId], references: [id], onDelete: Cascade)
  staffMembers      ClinicStaff[]
  visits            Visit[]

  @@index([organizationId])
  @@index([physicianId])
  @@map("clinics")
}

model ClinicStaff {
  id                String   @id @default(uuid())
  clinicId          String
  userId            String
  role              String   @default("RECEPTIONIST") // RECEPTIONIST, NURSE, ASSISTANT
  permissions       Json?    // { canCreatePatients: true, canViewNotes: false, ... }
  isActive          Boolean  @default(true)
  createdAt         DateTime @default(now())

  clinic            Clinic   @relation(fields: [clinicId], references: [id], onDelete: Cascade)
  user              User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([clinicId, userId])
  @@index([clinicId])
  @@index([userId])
  @@map("clinic_staff")
}

// ============================================================================
// TEBRAZI — PATIENT & HEALTH PROFILE
// ============================================================================

model PatientProfile {
  id                String    @id @default(uuid())
  userId            String    @unique
  dateOfBirth       DateTime?
  gender            Gender?
  nationality       String?
  bloodType         String?
  emergencyContact  String?
  emergencyPhone    String?
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt

  user              User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  subprofiles       FamilySubprofile[]
  allergies         Allergy[]
  conditions        ChronicCondition[]
  medications       CurrentMedication[]

  @@index([userId])
  @@map("patient_profiles")
}

model FamilySubprofile {
  id                String             @id @default(uuid())
  patientProfileId  String
  name              String
  dateOfBirth       DateTime?
  gender            Gender?
  relation          SubprofileRelation
  bloodType         String?
  isActive          Boolean            @default(true)
  createdAt         DateTime           @default(now())
  updatedAt         DateTime           @updatedAt

  patientProfile    PatientProfile     @relation(fields: [patientProfileId], references: [id], onDelete: Cascade)
  allergies         Allergy[]
  conditions        ChronicCondition[]
  medications       CurrentMedication[]
  visits            Visit[]
  prescriptions     Prescription[]
  investigations    Investigation[]
  healthDocuments   HealthDocument[]
  interactions      DrugInteraction[]
  screenings        ScreeningRecommendation[]
  connections       DoctorPatientConnection[]

  @@index([patientProfileId])
  @@map("family_subprofiles")
}

model Allergy {
  id                String    @id @default(uuid())
  patientProfileId  String?
  subprofileId      String?
  allergen          String
  severity          String?   // MILD, MODERATE, SEVERE
  reaction          String?
  createdAt         DateTime  @default(now())

  patientProfile    PatientProfile?   @relation(fields: [patientProfileId], references: [id], onDelete: Cascade)
  subprofile        FamilySubprofile? @relation(fields: [subprofileId], references: [id], onDelete: Cascade)

  @@index([patientProfileId])
  @@index([subprofileId])
  @@map("allergies")
}

model ChronicCondition {
  id                String    @id @default(uuid())
  patientProfileId  String?
  subprofileId      String?
  condition         String
  diagnosedDate     DateTime?
  notes             String?
  isActive          Boolean   @default(true)
  createdAt         DateTime  @default(now())

  patientProfile    PatientProfile?   @relation(fields: [patientProfileId], references: [id], onDelete: Cascade)
  subprofile        FamilySubprofile? @relation(fields: [subprofileId], references: [id], onDelete: Cascade)

  @@index([patientProfileId])
  @@index([subprofileId])
  @@map("chronic_conditions")
}

model CurrentMedication {
  id                String    @id @default(uuid())
  patientProfileId  String?
  subprofileId      String?
  drugName          String
  dosage            String?
  frequency         String?
  prescribedBy      String?   // physician name or connection ref
  startDate         DateTime?
  endDate           DateTime?
  isActive          Boolean   @default(true)
  createdAt         DateTime  @default(now())

  patientProfile    PatientProfile?   @relation(fields: [patientProfileId], references: [id], onDelete: Cascade)
  subprofile        FamilySubprofile? @relation(fields: [subprofileId], references: [id], onDelete: Cascade)

  @@index([patientProfileId])
  @@index([subprofileId])
  @@map("current_medications")
}

// ============================================================================
// TEBRAZI — SOCIAL GRAPH (DOCTOR-PATIENT CONNECTIONS)
// ============================================================================

model DoctorPatientConnection {
  id                String           @id @default(uuid())
  physicianUserId   String
  patientUserId     String
  subprofileId      String?          // null = primary patient, set = family member
  status            ConnectionStatus @default(PENDING)
  initiatedBy       String           // userId of who sent the request
  connectedAt       DateTime?
  createdAt         DateTime         @default(now())
  updatedAt         DateTime         @updatedAt

  physicianUser     User             @relation("PhysicianConnections", fields: [physicianUserId], references: [id], onDelete: Cascade)
  patientUser       User             @relation("PatientConnections", fields: [patientUserId], references: [id], onDelete: Cascade)
  subprofile        FamilySubprofile? @relation(fields: [subprofileId], references: [id], onDelete: SetNull)

  @@unique([physicianUserId, patientUserId, subprofileId])
  @@index([physicianUserId])
  @@index([patientUserId])
  @@index([status])
  @@map("doctor_patient_connections")
}

// ============================================================================
// TEBRAZI — CLINICAL VISITS & DOCUMENTATION
// ============================================================================

model Visit {
  id                String      @id @default(uuid())
  organizationId    String
  clinicId          String
  physicianId       String
  patientUserId     String
  subprofileId      String?
  status            VisitStatus @default(IN_PROGRESS)

  // Raw input
  audioUrl          String?     // S3 path to voice recording
  rawTranscript     String?     @db.Text
  rawNotes          String?     @db.Text

  // Structured SOAP note
  subjective        String?     @db.Text
  objective         String?     @db.Text
  assessment        String?     @db.Text
  plan              String?     @db.Text

  // Metadata
  chiefComplaint    String?
  diagnosis         String[]     @default([])
  followUpDate      DateTime?
  followUpNotes     String?
  visitDate         DateTime     @default(now())
  completedAt       DateTime?
  createdAt         DateTime     @default(now())
  updatedAt         DateTime     @updatedAt

  organization      Organization       @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  clinic            Clinic             @relation(fields: [clinicId], references: [id], onDelete: Cascade)
  physician         PhysicianProfile   @relation(fields: [physicianId], references: [id], onDelete: Cascade)
  subprofile        FamilySubprofile?  @relation(fields: [subprofileId], references: [id], onDelete: SetNull)
  prescriptions     Prescription[]
  investigations    Investigation[]

  @@index([organizationId])
  @@index([clinicId])
  @@index([physicianId])
  @@index([patientUserId])
  @@index([subprofileId])
  @@index([visitDate])
  @@index([status])
  @@map("visits")
}

model Prescription {
  id                String             @id @default(uuid())
  visitId           String
  physicianId       String
  subprofileId      String?
  status            PrescriptionStatus @default(DRAFT)

  // Prescription items stored as JSON array
  medications       Json               // [{ drugName, dosage, frequency, duration, instructions }]

  notes             String?
  signedAt          DateTime?
  sentToPatientAt   DateTime?
  pdfUrl            String?            // S3 path to generated PDF
  createdAt         DateTime           @default(now())
  updatedAt         DateTime           @updatedAt

  visit             Visit              @relation(fields: [visitId], references: [id], onDelete: Cascade)
  physician         PhysicianProfile   @relation(fields: [physicianId], references: [id], onDelete: Cascade)
  subprofile        FamilySubprofile?  @relation(fields: [subprofileId], references: [id], onDelete: SetNull)

  @@index([visitId])
  @@index([physicianId])
  @@index([subprofileId])
  @@index([status])
  @@map("prescriptions")
}

model Investigation {
  id                String              @id @default(uuid())
  visitId           String
  subprofileId      String?
  type              String              // BLOOD_WORK, XRAY, MRI, CT_SCAN, ULTRASOUND, LAB, OTHER
  name              String
  instructions      String?
  status            InvestigationStatus @default(REQUESTED)
  resultUrl         String?             // S3 path to uploaded result
  resultNotes       String?
  requestedAt       DateTime            @default(now())
  completedAt       DateTime?

  visit             Visit               @relation(fields: [visitId], references: [id], onDelete: Cascade)
  subprofile        FamilySubprofile?   @relation(fields: [subprofileId], references: [id], onDelete: SetNull)

  @@index([visitId])
  @@index([subprofileId])
  @@index([status])
  @@map("investigations")
}

// ============================================================================
// TEBRAZI — HEALTH DOCUMENTS & TIMELINE
// ============================================================================

model HealthDocument {
  id                String    @id @default(uuid())
  subprofileId      String?
  patientUserId     String
  category          String    // LAB_RESULT, PRESCRIPTION, VACCINATION, IMAGING, REPORT, OTHER
  title             String
  description       String?
  fileUrl           String    // S3 path
  fileType          String?   // pdf, image, etc.
  fileSize          Int?
  uploadedBy        String    // userId
  source            String?   // "doctor_visit", "manual_upload", "investigation"
  sourceId          String?   // visitId or investigationId reference
  createdAt         DateTime  @default(now())

  subprofile        FamilySubprofile? @relation(fields: [subprofileId], references: [id], onDelete: SetNull)

  @@index([patientUserId])
  @@index([subprofileId])
  @@index([category])
  @@index([createdAt])
  @@map("health_documents")
}

// ============================================================================
// TEBRAZI — AI HEALTH INTELLIGENCE
// ============================================================================

model DrugInteraction {
  id                String             @id @default(uuid())
  subprofileId      String
  drug1             String
  drug2             String
  severity          InteractionSeverity
  description       String             @db.Text
  recommendation    String?            @db.Text
  detectedAt        DateTime           @default(now())
  acknowledgedAt    DateTime?
  acknowledgedBy    String?            // userId

  subprofile        FamilySubprofile   @relation(fields: [subprofileId], references: [id], onDelete: Cascade)

  @@index([subprofileId])
  @@index([severity])
  @@map("drug_interactions")
}

model ScreeningRecommendation {
  id                String           @id @default(uuid())
  subprofileId      String
  screeningType     String           // CHOLESTEROL, DIABETES, MAMMOGRAM, COLONOSCOPY, etc.
  reason            String           @db.Text
  priority          ScreeningPriority @default(ROUTINE)
  dueDate           DateTime?
  completedAt       DateTime?
  dismissedAt       DateTime?
  createdAt         DateTime         @default(now())

  subprofile        FamilySubprofile @relation(fields: [subprofileId], references: [id], onDelete: Cascade)

  @@index([subprofileId])
  @@index([priority])
  @@map("screening_recommendations")
}
```

### ERD Relationship Diagram

```mermaid
erDiagram
    User ||--o| PhysicianProfile : "has physician profile"
    User ||--o| PatientProfile : "has patient profile"
    User ||--o{ ClinicStaff : "staff at clinics"
    User ||--o{ DoctorPatientConnection : "physician connections"
    User ||--o{ DoctorPatientConnection : "patient connections"

    PhysicianProfile ||--o{ Clinic : "owns clinics"
    PhysicianProfile ||--o{ Visit : "conducts visits"
    PhysicianProfile ||--o{ Prescription : "writes prescriptions"

    Clinic ||--o{ ClinicStaff : "has staff"
    Clinic ||--o{ Visit : "hosts visits"

    PatientProfile ||--o{ FamilySubprofile : "has family members"
    PatientProfile ||--o{ Allergy : "has allergies"
    PatientProfile ||--o{ ChronicCondition : "has conditions"
    PatientProfile ||--o{ CurrentMedication : "takes medications"

    FamilySubprofile ||--o{ Allergy : "has allergies"
    FamilySubprofile ||--o{ ChronicCondition : "has conditions"
    FamilySubprofile ||--o{ CurrentMedication : "takes medications"
    FamilySubprofile ||--o{ Visit : "has visits"
    FamilySubprofile ||--o{ Prescription : "has prescriptions"
    FamilySubprofile ||--o{ Investigation : "has investigations"
    FamilySubprofile ||--o{ HealthDocument : "has documents"
    FamilySubprofile ||--o{ DrugInteraction : "has interaction alerts"
    FamilySubprofile ||--o{ ScreeningRecommendation : "has screenings"
    FamilySubprofile ||--o{ DoctorPatientConnection : "connected to doctors"

    Visit ||--o{ Prescription : "generates prescriptions"
    Visit ||--o{ Investigation : "orders investigations"

    Organization ||--o{ Clinic : "has clinics"
    Organization ||--o{ Visit : "has visits"
```

### Model Count Summary

| Category | Models | Count |
|----------|--------|-------|
| Base Template (existing) | Organization, OrganizationMember, Subscription, Invitation, User, Session, PasswordResetToken, Dashboard, Report, Document, ChatHistory | 11 |
| Tebrazi — Physician/Clinic | PhysicianProfile, Clinic, ClinicStaff | 3 |
| Tebrazi — Patient/Health | PatientProfile, FamilySubprofile, Allergy, ChronicCondition, CurrentMedication | 5 |
| Tebrazi — Social Graph | DoctorPatientConnection | 1 |
| Tebrazi — Clinical | Visit, Prescription, Investigation | 3 |
| Tebrazi — Health Vault | HealthDocument | 1 |
| Tebrazi — AI Intelligence | DrugInteraction, ScreeningRecommendation | 2 |
| **Total** | | **26 models** |

---

## 5. API Design — All Endpoints

### Existing Base Template Endpoints (Keep As-Is)
- `POST /api/auth/login` — Login
- `POST /api/auth/register` — Register
- `POST /api/auth/forgot-password` — Password reset
- `POST /api/auth/reset-password` — Set new password
- `GET /api/health` — Health check
- `GET /api/organization/*` — Organization CRUD
- `POST /api/organization/invite` — Team invitations
- `GET /api/manager/*` — Manager routes (dashboards, reports, documents, etc.)
- `POST /api/v1/ai/chat/:chatflowId` — AI proxy

### New Tebrazi API Endpoints

#### Physician & Clinic (`/api/physician`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/physician/profile` | Create/update physician profile |
| `GET` | `/api/physician/profile` | Get current physician's profile |
| `GET` | `/api/physician/profile/:id` | Get physician profile by ID (public) |
| `POST` | `/api/physician/clinics` | Create a clinic |
| `GET` | `/api/physician/clinics` | List doctor's clinics |
| `PUT` | `/api/physician/clinics/:id` | Update clinic details |
| `DELETE` | `/api/physician/clinics/:id` | Deactivate a clinic |
| `POST` | `/api/physician/clinics/:id/staff` | Invite staff to clinic |
| `GET` | `/api/physician/clinics/:id/staff` | List clinic staff |
| `PUT` | `/api/physician/clinics/:id/staff/:staffId` | Update staff role/permissions |
| `DELETE` | `/api/physician/clinics/:id/staff/:staffId` | Remove staff member |
| `GET` | `/api/physician/patients` | List connected patients |
| `GET` | `/api/physician/dashboard` | Clinic analytics dashboard data |
| `GET` | `/api/physician/analytics` | Date-range analytics (trends, diagnoses) |

#### Patient & Health Profile (`/api/patient`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/patient/profile` | Create/update patient profile |
| `GET` | `/api/patient/profile` | Get current patient's profile |
| `POST` | `/api/patient/subprofiles` | Create family subprofile |
| `GET` | `/api/patient/subprofiles` | List all family subprofiles |
| `PUT` | `/api/patient/subprofiles/:id` | Update subprofile |
| `DELETE` | `/api/patient/subprofiles/:id` | Remove subprofile |
| `POST` | `/api/patient/allergies` | Add allergy (to profile or subprofile) |
| `DELETE` | `/api/patient/allergies/:id` | Remove allergy |
| `POST` | `/api/patient/conditions` | Add chronic condition |
| `DELETE` | `/api/patient/conditions/:id` | Remove condition |
| `POST` | `/api/patient/medications` | Add current medication |
| `PUT` | `/api/patient/medications/:id` | Update medication |
| `DELETE` | `/api/patient/medications/:id` | Remove medication |

#### Social Graph — Connections (`/api/connections`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/connections/request` | Send connection request (doctor↔patient) |
| `PUT` | `/api/connections/:id/accept` | Accept connection request |
| `PUT` | `/api/connections/:id/reject` | Reject connection request |
| `DELETE` | `/api/connections/:id` | Remove connection |
| `GET` | `/api/connections/my-doctors` | Patient: list connected doctors |
| `GET` | `/api/connections/my-patients` | Doctor: list connected patients |
| `GET` | `/api/connections/pending` | List pending requests |
| `GET` | `/api/connections/search/doctors` | Search doctors by name/specialty |

#### Clinical Visits (`/api/visits`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/visits` | Start a new visit |
| `GET` | `/api/visits` | List visits (filtered by clinic, patient, date) |
| `GET` | `/api/visits/:id` | Get full visit detail with SOAP |
| `PUT` | `/api/visits/:id` | Update visit (raw notes, SOAP fields) |
| `PUT` | `/api/visits/:id/complete` | Mark visit as completed |
| `POST` | `/api/visits/:id/transcribe` | Upload audio → run AI transcription |
| `POST` | `/api/visits/:id/generate-soap` | Run AI SOAP note generation |
| `DELETE` | `/api/visits/:id` | Cancel/delete visit |

#### Prescriptions (`/api/prescriptions`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/prescriptions` | Create prescription from visit |
| `GET` | `/api/prescriptions/:id` | Get prescription detail |
| `PUT` | `/api/prescriptions/:id` | Edit prescription medications |
| `PUT` | `/api/prescriptions/:id/confirm` | Confirm & sign prescription |
| `POST` | `/api/prescriptions/:id/send` | Send prescription to patient |
| `POST` | `/api/prescriptions/:id/check-interactions` | Run drug interaction check |
| `GET` | `/api/prescriptions/:id/pdf` | Generate/download prescription PDF |
| `GET` | `/api/prescriptions/patient/:subprofileId` | Get all Rx for a subprofile |

#### Investigations (`/api/investigations`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/investigations` | Create investigation request |
| `GET` | `/api/investigations` | List investigations (filtered) |
| `PUT` | `/api/investigations/:id` | Update investigation status |
| `POST` | `/api/investigations/:id/upload-result` | Upload result file |

#### Health Vault (`/api/health-vault`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/health-vault/upload` | Upload health document |
| `GET` | `/api/health-vault/documents` | List documents (filter by category, subprofile) |
| `GET` | `/api/health-vault/timeline` | Get unified health timeline |
| `DELETE` | `/api/health-vault/documents/:id` | Remove document |

#### AI Health Intelligence (`/api/ai-health`)
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/ai-health/chat` | Conversational health data query |
| `GET` | `/api/ai-health/interactions/:subprofileId` | Get drug interactions for profile |
| `PUT` | `/api/ai-health/interactions/:id/acknowledge` | Acknowledge interaction alert |
| `GET` | `/api/ai-health/screenings/:subprofileId` | Get screening recommendations |
| `PUT` | `/api/ai-health/screenings/:id/dismiss` | Dismiss screening recommendation |
| `PUT` | `/api/ai-health/screenings/:id/complete` | Mark screening as completed |

**Total new endpoints: ~60**

---

## 6. Sidebar Navigation

### Physician View (when user type = PHYSICIAN)

```
📋  CLINICAL
├── 🏠 Dashboard              /
├── 📅 Today's Patients       /today
├── 📋 My Patients            /patients
└── 🔗 Connections            /connections

📝  DOCUMENTATION
├── 📝 Visits                 /visits
├── 💊 Prescriptions          /prescriptions
└── 🔬 Investigations         /investigations

📊  ANALYTICS
├── 📊 Clinic Analytics       /analytics/clinic
└── 🤖 Report Bot             /report-bot

⚙️  SYSTEM
├── 🏥 My Clinics             /clinics
├── ⚙️ Settings               /settings
├── 📚 Documentation          /docs
└── 🎓 Campus                 /campus
```

### Patient View (when user type = PATIENT)

```
🏥  MY HEALTH
├── 🏠 Dashboard              /
├── ❤️ Health Timeline        /timeline
├── 📄 My Documents           /my-documents
└── 👨‍👩‍👧‍👦 Family               /family

👨‍⚕️  MY DOCTORS
├── 🔗 My Doctors             /my-doctors
└── 📬 Visit Inbox            /inbox

🤖  AI HEALTH
├── 💬 Health Chat            /health-chat
├── 💊 Drug Interactions      /interactions
└── 🩺 Screenings             /screenings

⚙️  SYSTEM
├── ⚙️ Settings               /settings
└── 📚 Documentation          /docs
```

### Receptionist View (when user type = RECEPTIONIST)

```
📋  CLINIC
├── 🏠 Dashboard              /
├── 📅 Today's Patients       /today
├── 📋 Patient Files          /patients
└── 🔗 Connections            /connections

⚙️  SYSTEM
└── ⚙️ Settings               /settings
```

---

## 7. Page List with Descriptions

### Shared Pages (All User Types)

| Page | Route | Description |
|------|-------|-------------|
| **Login** | `/login` | Email/password login with Tebrazi branding |
| **Sign Up** | `/signup` | Multi-step: choose role (Doctor/Patient) → fill profile |
| **Settings** | `/settings` | Profile, Appearance, Organization, Team, Subscription tabs |
| **Documentation** | `/docs` | Tebrazi help docs and SDK gallery |

### Physician Pages

| Page | Route | Description |
|------|-------|-------------|
| **Physician Dashboard** | `/` | Today's stats: patients seen, new vs follow-up, pending labs, upcoming appointments. Quick-action cards |
| **Today's Patients** | `/today` | Patient queue for today. Receptionist-created files + scheduled appointments. Click to open visit |
| **My Patients** | `/patients` | Searchable/filterable table of all connected patients. Click → patient detail with visit history |
| **Patient Detail** | `/patients/:id` | Full patient record: health profile, allergies, conditions, visit history, timeline, documents |
| **Connections** | `/connections` | Manage doctor-patient connections. Accept/reject requests. Search & invite patients |
| **New Visit** | `/visits/new/:patientId` | Core clinical workflow: voice record OR type → AI transcription → SOAP generation → review & confirm |
| **Visit Detail** | `/visits/:id` | Full SOAP note view, attached prescriptions, investigations, edit capability |
| **Visit List** | `/visits` | Chronological list of all visits across clinics, filterable by date/patient/clinic |
| **Prescriptions** | `/prescriptions` | All prescriptions written. Filter by date, patient, status |
| **Prescription Detail** | `/prescriptions/:id` | View formatted Rx, drug interaction alerts, sign & send to patient, download PDF |
| **Investigations** | `/investigations` | List of ordered investigations. Status tracking. View uploaded results |
| **My Clinics** | `/clinics` | Manage clinic profiles, staff invitations, working hours, clinic branding |
| **Clinic Analytics** | `/analytics/clinic` | Date-range charts: patient volume, diagnoses, Rx patterns, follow-up rates |
| **Report Bot** | `/report-bot` | AI chatbot for generating clinical reports |

### Patient Pages

| Page | Route | Description |
|------|-------|-------------|
| **Patient Dashboard** | `/` | Welcome + health summary: upcoming follow-ups, unread visit summaries, active medications, recent drug interaction alerts, screening recommendations |
| **Health Timeline** | `/timeline` | Unified chronological view: visits, prescriptions, labs, documents. Filter by doctor, type, date |
| **My Documents** | `/my-documents` | Uploaded health documents: lab results, scans, prescriptions, vaccinations. Upload + categorize |
| **Family** | `/family` | Family subprofiles grid. Create/edit/switch profiles. Each shows health summary |
| **Subprofile Detail** | `/family/:id` | Full health record for family member: allergies, conditions, meds, timeline, doctors |
| **My Doctors** | `/my-doctors` | Connected doctors list with specialty, clinic info. Search & add new doctors |
| **Visit Inbox** | `/inbox` | Visit summaries received from doctors. View SOAP, Rx, investigation requests. Mark as read |
| **Visit Summary** | `/inbox/:visitId` | Detailed view of a visit summary: diagnosis, SOAP note, prescription, investigation requests |
| **Health Chat** | `/health-chat` | AI conversational agent: ask questions about your health records in natural language |
| **Drug Interactions** | `/interactions` | Active drug interaction alerts across all profiles. Acknowledge/act on alerts |
| **Screenings** | `/screenings` | AI-recommended health screenings. Complete or dismiss. Per-profile filtering |

### Page Count Summary

| Category | Count |
|----------|-------|
| Shared (Login, Signup, Settings, Docs) | 4 |
| Physician Pages | 14 |
| Patient Pages | 11 |
| **Total unique pages** | **~25 new pages** |

---

## User Review Required

> [!IMPORTANT]
> **Role-based routing:** The sidebar and homepage will be completely different for physicians vs patients. The `User` model needs a `userType` field (`PHYSICIAN` / `PATIENT` / `RECEPTIONIST`) to drive this. The sign-up flow will ask users to choose their role upfront.

> [!WARNING]
> **Multi-tenancy mapping:** In the base template, `Organization` = a tenant. For Tebrazi, each **Clinic** maps to an Organization. When a physician creates a clinic, we create an Organization behind the scenes. This preserves the existing multi-tenant scoping pattern while matching the Tebrazi domain model.

> [!IMPORTANT]
> **Phase 1 scope boundary:** This design covers Phase 1 only. The following are explicitly **deferred to Phase 2**: telemedicine/video calls, appointment booking, payment gateway, pregnancy/baby tracking, period/ovulation tracking, physician newsfeed, specialty discussion clubs, hospital tier, virtual marketplace.

---

## Verification Plan

### Manual Verification (by user)
1. **Review this design document** — confirm business goals, feature list, user flows, and page structure match your vision
2. **Validate ERD** — confirm all Prisma models and relationships cover the data needs
3. **Review API endpoints** — confirm all operations are covered and the URL structure makes sense
4. **Approve sidebar navigation** — confirm the physician/patient/receptionist views are correct
5. **Confirm Phase 1 scope** — verify what's included vs deferred to Phase 2

### Post-Implementation Testing (after build)
1. Run Prisma migrations and verify all tables are created
2. Seed database with sample physicians, patients, clinics, visits
3. Browser-test each page renders correctly in both dark/light mode
4. Verify role-based sidebar shows correct navigation per user type
5. Test core visit documentation flow end-to-end
6. Verify all 5 locale files have complete translations for new keys
