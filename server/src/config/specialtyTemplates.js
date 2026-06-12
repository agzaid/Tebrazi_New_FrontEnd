/**
 * Specialty-Specific Visit Exam Templates
 *
 * Each specialty defines structured exam fields that appear between
 * Vitals and SOAP on the visit detail page. Values are stored in
 * visit.specialtyData (JSON column).
 *
 * Field types: text, number, select, date, textarea
 * Paired fields (OD/OS, R/L) use a `paired: true` flag for side-by-side layout.
 */

const SPECIALTY_TEMPLATES = {
    ophthalmology: {
        key: 'ophthalmology',
        label: 'Ophthalmology Exam',
        icon: '👁️',
        sections: [
            {
                title: 'Visual Acuity',
                paired: true, // OD/OS side-by-side
                fields: [
                    { key: 'va_uncorrected_od', label: 'VA Uncorrected (OD)', type: 'text', placeholder: '6/6' },
                    { key: 'va_uncorrected_os', label: 'VA Uncorrected (OS)', type: 'text', placeholder: '6/6' },
                    { key: 'va_corrected_od', label: 'BCVA (OD)', type: 'text', placeholder: '6/6' },
                    { key: 'va_corrected_os', label: 'BCVA (OS)', type: 'text', placeholder: '6/6' },
                ]
            },
            {
                title: 'Intraocular Pressure',
                paired: true,
                fields: [
                    { key: 'iop_od', label: 'IOP (OD)', type: 'number', unit: 'mmHg', placeholder: '14' },
                    { key: 'iop_os', label: 'IOP (OS)', type: 'number', unit: 'mmHg', placeholder: '14' },
                ]
            },
            {
                title: 'Pupil & Refraction',
                paired: true,
                fields: [
                    { key: 'pupil_od', label: 'Pupil (OD)', type: 'text', placeholder: 'RAPD -, 3mm, reactive' },
                    { key: 'pupil_os', label: 'Pupil (OS)', type: 'text', placeholder: 'RAPD -, 3mm, reactive' },
                    { key: 'refraction_od', label: 'Refraction (OD)', type: 'text', placeholder: '-2.00/-0.50x180' },
                    { key: 'refraction_os', label: 'Refraction (OS)', type: 'text', placeholder: '-2.00/-0.50x180' },
                ]
            },
            {
                title: 'Anterior Segment (Slit Lamp)',
                paired: true,
                fields: [
                    { key: 'anterior_od', label: 'Anterior Segment (OD)', type: 'textarea', placeholder: 'Conjunctiva, cornea, AC, iris, lens' },
                    { key: 'anterior_os', label: 'Anterior Segment (OS)', type: 'textarea', placeholder: 'Conjunctiva, cornea, AC, iris, lens' },
                ]
            },
            {
                title: 'Fundus Examination',
                paired: true,
                fields: [
                    { key: 'fundus_od', label: 'Fundus (OD)', type: 'textarea', placeholder: 'CDR, disc, macula, vessels, periphery' },
                    { key: 'fundus_os', label: 'Fundus (OS)', type: 'textarea', placeholder: 'CDR, disc, macula, vessels, periphery' },
                ]
            },
        ]
    },

    cardiology: {
        key: 'cardiology',
        label: 'Cardiology Exam',
        icon: '🫀',
        sections: [
            {
                title: 'Cardiac Symptoms',
                fields: [
                    { key: 'chest_pain', label: 'Chest Pain', type: 'select', options: ['None', 'Typical angina', 'Atypical angina', 'Nonanginal', 'Unspecified'] },
                    { key: 'nyha_class', label: 'NYHA Class', type: 'select', options: ['I', 'II', 'III', 'IV'] },
                    { key: 'palpitations', label: 'Palpitations', type: 'select', options: ['None', 'Intermittent', 'Persistent'] },
                    { key: 'syncope', label: 'Syncope/Pre-syncope', type: 'select', options: ['None', 'Pre-syncope', 'Syncope'] },
                ]
            },
            {
                title: 'Cardiac Examination',
                fields: [
                    { key: 'jvp', label: 'JVP', type: 'text', placeholder: 'Normal / Elevated (cm)' },
                    { key: 'heart_sounds', label: 'Heart Sounds', type: 'text', placeholder: 'S1 S2 normal, no murmurs' },
                    { key: 'peripheral_edema', label: 'Peripheral Edema', type: 'select', options: ['None', 'Trace', '1+', '2+', '3+', '4+'] },
                    { key: 'carotid_bruit', label: 'Carotid Bruit', type: 'select', options: ['Absent', 'Present (R)', 'Present (L)', 'Bilateral'] },
                ]
            },
            {
                title: 'Investigations',
                fields: [
                    { key: 'ecg_findings', label: 'ECG Findings', type: 'textarea', placeholder: 'Rhythm, rate, axis, intervals, ST changes' },
                    { key: 'echo_ef', label: 'Echo EF', type: 'number', unit: '%', placeholder: '55' },
                    { key: 'echo_notes', label: 'Echo Notes', type: 'textarea', placeholder: 'Valvular, wall motion, diastolic function' },
                ]
            },
        ]
    },

    neurology: {
        key: 'neurology',
        label: 'Neurological Exam',
        icon: '🧠',
        sections: [
            {
                title: 'Mental Status',
                fields: [
                    { key: 'gcs', label: 'GCS', type: 'number', unit: '/15', placeholder: '15' },
                    { key: 'orientation', label: 'Orientation', type: 'select', options: ['Fully oriented (x3)', 'Oriented to person only', 'Oriented to person & place', 'Disoriented'] },
                    { key: 'speech', label: 'Speech', type: 'text', placeholder: 'Fluent, no dysarthria' },
                ]
            },
            {
                title: 'Cranial Nerves & Motor',
                fields: [
                    { key: 'cranial_nerves', label: 'Cranial Nerves', type: 'text', placeholder: 'II-XII intact' },
                    { key: 'motor_ue', label: 'Motor Power (UE)', type: 'text', placeholder: '5/5 bilateral' },
                    { key: 'motor_le', label: 'Motor Power (LE)', type: 'text', placeholder: '5/5 bilateral' },
                    { key: 'muscle_tone', label: 'Muscle Tone', type: 'text', placeholder: 'Normal / Increased / Decreased' },
                ]
            },
            {
                title: 'Sensory, Reflexes & Coordination',
                fields: [
                    { key: 'sensory', label: 'Sensory', type: 'text', placeholder: 'Intact to light touch, pinprick' },
                    { key: 'reflexes', label: 'Deep Tendon Reflexes', type: 'text', placeholder: '2+ symmetric' },
                    { key: 'plantars', label: 'Plantars', type: 'text', placeholder: 'Downgoing bilateral' },
                    { key: 'coordination', label: 'Coordination', type: 'text', placeholder: 'Finger-nose, heel-shin intact' },
                    { key: 'gait', label: 'Gait', type: 'select', options: ['Normal', 'Ataxic', 'Spastic', 'Shuffling', 'Waddling', 'Unable to assess'] },
                ]
            },
        ]
    },

    orthopedics: {
        key: 'orthopedics',
        label: 'Orthopedic Exam',
        icon: '🦴',
        sections: [
            {
                title: 'Affected Area',
                fields: [
                    { key: 'affected_region', label: 'Joint / Region', type: 'text', placeholder: 'e.g. Right knee, L4-L5' },
                    { key: 'mechanism', label: 'Mechanism of Injury', type: 'text', placeholder: 'Trauma, overuse, spontaneous' },
                ]
            },
            {
                title: 'Examination',
                fields: [
                    { key: 'rom_active', label: 'ROM (Active)', type: 'text', placeholder: 'Flexion 0-120°, full extension' },
                    { key: 'rom_passive', label: 'ROM (Passive)', type: 'text', placeholder: 'Full / Limited' },
                    { key: 'muscle_strength', label: 'Muscle Strength', type: 'text', placeholder: '5/5' },
                    { key: 'swelling', label: 'Swelling', type: 'select', options: ['None', 'Mild', 'Moderate', 'Severe'] },
                    { key: 'tenderness', label: 'Tenderness', type: 'text', placeholder: 'Location and grade' },
                    { key: 'special_tests', label: 'Special Tests', type: 'textarea', placeholder: 'McMurray, Lachman, Thomas, etc.' },
                    { key: 'neurovascular', label: 'Neurovascular Status', type: 'text', placeholder: 'Distal pulses present, sensation intact' },
                ]
            },
        ]
    },

    pediatrics: {
        key: 'pediatrics',
        label: 'Pediatric Exam',
        icon: '👶',
        sections: [
            {
                title: 'Growth',
                fields: [
                    { key: 'weight_percentile', label: 'Weight Percentile', type: 'text', placeholder: '50th' },
                    { key: 'height_percentile', label: 'Height Percentile', type: 'text', placeholder: '50th' },
                    { key: 'head_circumference', label: 'Head Circumference', type: 'number', unit: 'cm', placeholder: '35' },
                    { key: 'bmi_percentile', label: 'BMI Percentile', type: 'text', placeholder: '50th' },
                ]
            },
            {
                title: 'Development & Nutrition',
                fields: [
                    { key: 'milestones', label: 'Developmental Milestones', type: 'textarea', placeholder: 'Age-appropriate? Gross motor, fine motor, language, social' },
                    { key: 'feeding', label: 'Feeding', type: 'text', placeholder: 'Breastfed / Formula / Solid foods' },
                    { key: 'vaccination_status', label: 'Vaccination Status', type: 'select', options: ['Up to date', 'Behind schedule', 'Not vaccinated', 'Unknown'] },
                ]
            },
            {
                title: 'Pediatric Specifics',
                fields: [
                    { key: 'fontanelle', label: 'Fontanelle', type: 'select', options: ['Open & flat', 'Open & bulging', 'Open & sunken', 'Closed', 'N/A'] },
                    { key: 'hydration', label: 'Hydration Status', type: 'select', options: ['Well hydrated', 'Mild dehydration', 'Moderate dehydration', 'Severe dehydration'] },
                    { key: 'activity_level', label: 'Activity Level', type: 'select', options: ['Active & alert', 'Irritable', 'Lethargic', 'Unresponsive'] },
                ]
            },
        ]
    },

    pulmonology: {
        key: 'pulmonology',
        label: 'Pulmonology Exam',
        icon: '🫁',
        sections: [
            {
                title: 'Respiratory Symptoms',
                fields: [
                    { key: 'dyspnea_mmrc', label: 'Dyspnea (mMRC)', type: 'select', options: ['0 — No breathlessness', '1 — Walking on hills', '2 — Slower than peers', '3 — Stops after 100m', '4 — Too breathless to leave house'] },
                    { key: 'cough', label: 'Cough', type: 'select', options: ['None', 'Dry', 'Productive'] },
                    { key: 'sputum', label: 'Sputum', type: 'text', placeholder: 'Color, amount, blood-tinged' },
                    { key: 'wheezing', label: 'Wheezing', type: 'select', options: ['None', 'Expiratory', 'Inspiratory', 'Both'] },
                ]
            },
            {
                title: 'Examination',
                fields: [
                    { key: 'breath_sounds', label: 'Breath Sounds', type: 'textarea', placeholder: 'Clear, wheeze, crackles, rhonchi, diminished' },
                    { key: 'chest_expansion', label: 'Chest Expansion', type: 'text', placeholder: 'Symmetric / Reduced (side)' },
                    { key: 'percussion', label: 'Percussion', type: 'text', placeholder: 'Resonant / Dull / Hyperresonant' },
                ]
            },
            {
                title: 'Spirometry / PFT',
                fields: [
                    { key: 'fev1', label: 'FEV1', type: 'number', unit: '% predicted', placeholder: '80' },
                    { key: 'fvc', label: 'FVC', type: 'number', unit: '% predicted', placeholder: '85' },
                    { key: 'fev1_fvc', label: 'FEV1/FVC', type: 'number', unit: '%', placeholder: '75' },
                    { key: 'peak_flow', label: 'Peak Flow', type: 'number', unit: 'L/min', placeholder: '400' },
                ]
            },
        ]
    },

    internal_medicine: {
        key: 'internal_medicine',
        label: 'Systems Review',
        icon: '🩺',
        sections: [
            {
                title: 'General & HEENT',
                fields: [
                    { key: 'general_appearance', label: 'General Appearance', type: 'text', placeholder: 'Well-appearing, NAD' },
                    { key: 'heent', label: 'HEENT', type: 'textarea', placeholder: 'Head: NC/AT. Eyes: PERRLA. Ears: TMs clear. Throat: no erythema' },
                    { key: 'lymph_nodes', label: 'Lymph Nodes', type: 'text', placeholder: 'No lymphadenopathy' },
                ]
            },
            {
                title: 'Chest & Cardiovascular',
                fields: [
                    { key: 'cardiovascular', label: 'Cardiovascular', type: 'textarea', placeholder: 'RRR, no murmurs, no JVD' },
                    { key: 'respiratory', label: 'Respiratory', type: 'textarea', placeholder: 'CTA bilaterally, no wheezes/crackles' },
                ]
            },
            {
                title: 'Abdomen & Extremities',
                fields: [
                    { key: 'abdomen', label: 'Abdomen', type: 'textarea', placeholder: 'Soft, non-tender, no organomegaly, BS+' },
                    { key: 'extremities', label: 'Extremities', type: 'text', placeholder: 'No edema, pulses 2+ symmetric' },
                    { key: 'skin', label: 'Skin', type: 'text', placeholder: 'No rash, no lesions' },
                    { key: 'neurological', label: 'Neurological', type: 'text', placeholder: 'A&O x3, CN II-XII intact, normal gait' },
                ]
            },
        ]
    },

    dermatology: {
        key: 'dermatology',
        label: 'Dermatology Exam',
        icon: '🧬',
        sections: [
            {
                title: 'Lesion Morphology',
                fields: [
                    { key: 'lesion_type', label: 'Lesion Type', type: 'select', options: ['Macule', 'Papule', 'Plaque', 'Nodule', 'Vesicle', 'Bulla', 'Pustule', 'Patch', 'Wheal', 'Cyst', 'Ulcer', 'Erosion', 'Other'] },
                    { key: 'distribution', label: 'Distribution', type: 'text', placeholder: 'Face, trunk, bilateral upper extremities' },
                    { key: 'color', label: 'Color', type: 'text', placeholder: 'Erythematous, hyperpigmented, violaceous' },
                    { key: 'size', label: 'Size', type: 'text', placeholder: '2 x 3 cm' },
                ]
            },
            {
                title: 'Characteristics',
                fields: [
                    { key: 'border', label: 'Border', type: 'select', options: ['Well-defined', 'Irregular', 'Diffuse', 'Pedunculated'] },
                    { key: 'surface', label: 'Surface', type: 'text', placeholder: 'Scaly, crusted, smooth, verrucous' },
                    { key: 'texture', label: 'Texture', type: 'text', placeholder: 'Firm, soft, fluctuant' },
                    { key: 'associated_symptoms', label: 'Associated Symptoms', type: 'text', placeholder: 'Pruritus, pain, burning, none' },
                ]
            },
            {
                title: 'Additional Findings',
                fields: [
                    { key: 'nails', label: 'Nails', type: 'text', placeholder: 'Pitting, onycholysis, dystrophy' },
                    { key: 'hair', label: 'Hair / Scalp', type: 'text', placeholder: 'Alopecia, scaling' },
                    { key: 'dermoscopy', label: 'Dermoscopy', type: 'textarea', placeholder: 'Dermoscopic findings if performed' },
                ]
            },
        ]
    },

    obgyn: {
        key: 'obgyn',
        label: 'OB/GYN Exam',
        icon: '🤰',
        sections: [
            {
                title: 'Obstetric History',
                fields: [
                    { key: 'lmp', label: 'LMP', type: 'date' },
                    { key: 'gravida', label: 'Gravida', type: 'number', placeholder: '1' },
                    { key: 'para', label: 'Para', type: 'number', placeholder: '0' },
                    { key: 'gestational_age', label: 'Gestational Age', type: 'text', placeholder: '32+4 weeks' },
                ]
            },
            {
                title: 'Obstetric Examination',
                fields: [
                    { key: 'fundal_height', label: 'Fundal Height', type: 'number', unit: 'cm', placeholder: '32' },
                    { key: 'fhr', label: 'Fetal Heart Rate', type: 'number', unit: 'bpm', placeholder: '140' },
                    { key: 'presentation', label: 'Presentation', type: 'select', options: ['Cephalic', 'Breech', 'Transverse', 'Oblique', 'Not assessed'] },
                    { key: 'cervical_exam', label: 'Cervical Exam', type: 'text', placeholder: 'Dilation, effacement, station' },
                ]
            },
            {
                title: 'Gynecologic Notes',
                fields: [
                    { key: 'us_notes', label: 'Ultrasound Notes', type: 'textarea', placeholder: 'Biometry, AFI, placenta, anomalies' },
                    { key: 'gyn_exam', label: 'Gynecologic Exam', type: 'textarea', placeholder: 'Speculum, bimanual, cervix, adnexa' },
                ]
            },
        ]
    },

    psychiatry: {
        key: 'psychiatry',
        label: 'Mental Status Exam',
        icon: '🧠',
        sections: [
            {
                title: 'Appearance & Behavior',
                fields: [
                    { key: 'appearance', label: 'Appearance', type: 'text', placeholder: 'Well-groomed, appropriate attire' },
                    { key: 'behavior', label: 'Behavior', type: 'text', placeholder: 'Cooperative, good eye contact' },
                    { key: 'psychomotor', label: 'Psychomotor', type: 'select', options: ['Normal', 'Retardation', 'Agitation', 'Catatonia'] },
                    { key: 'mse_speech', label: 'Speech', type: 'text', placeholder: 'Normal rate/tone/volume' },
                ]
            },
            {
                title: 'Mood & Thought',
                fields: [
                    { key: 'mood', label: 'Mood', type: 'text', placeholder: 'Patient-reported (e.g. "depressed", "anxious")' },
                    { key: 'affect', label: 'Affect', type: 'text', placeholder: 'Congruent, flat, labile, restricted' },
                    { key: 'thought_process', label: 'Thought Process', type: 'select', options: ['Logical & goal-directed', 'Circumstantial', 'Tangential', 'Flight of ideas', 'Loose associations', 'Thought blocking'] },
                    { key: 'thought_content', label: 'Thought Content', type: 'textarea', placeholder: 'SI: denied. HI: denied. Delusions: none. Obsessions: none.' },
                ]
            },
            {
                title: 'Perception & Cognition',
                fields: [
                    { key: 'perception', label: 'Perception', type: 'text', placeholder: 'No hallucinations (auditory/visual)' },
                    { key: 'cognition', label: 'Cognition', type: 'text', placeholder: 'Oriented x3, attention intact, memory intact' },
                    { key: 'insight', label: 'Insight', type: 'select', options: ['Good', 'Fair', 'Poor', 'Absent'] },
                    { key: 'judgment', label: 'Judgment', type: 'select', options: ['Good', 'Fair', 'Poor', 'Impaired'] },
                ]
            },
        ]
    },

    ent: {
        key: 'ent',
        label: 'ENT Exam',
        icon: '🏥',
        sections: [
            {
                title: 'Ear',
                paired: true,
                fields: [
                    { key: 'ear_r', label: 'Ear (Right)', type: 'textarea', placeholder: 'Canal clear, TM intact, no effusion' },
                    { key: 'ear_l', label: 'Ear (Left)', type: 'textarea', placeholder: 'Canal clear, TM intact, no effusion' },
                ]
            },
            {
                title: 'Hearing & Nose',
                fields: [
                    { key: 'hearing', label: 'Hearing', type: 'text', placeholder: 'Weber midline, Rinne AC>BC bilateral' },
                    { key: 'nose', label: 'Nose', type: 'textarea', placeholder: 'Septum midline, turbinates normal, no discharge' },
                ]
            },
            {
                title: 'Throat & Neck',
                fields: [
                    { key: 'throat', label: 'Throat / Oropharynx', type: 'textarea', placeholder: 'Tonsils, pharynx, uvula midline, no exudate' },
                    { key: 'neck', label: 'Neck', type: 'text', placeholder: 'No lymphadenopathy, thyroid normal' },
                    { key: 'voice', label: 'Voice', type: 'text', placeholder: 'Normal / Hoarse' },
                    { key: 'laryngoscopy', label: 'Laryngoscopy', type: 'textarea', placeholder: 'Vocal cords mobile, no lesions' },
                ]
            },
        ]
    },
};

/**
 * Alias map: maps common specialty strings to template keys.
 * E.g., "Internal Medicine", "IM", "General Medicine" → internal_medicine
 */
const SPECIALTY_ALIASES = {
    // Ophthalmology
    'ophthalmology': 'ophthalmology',
    'ophthal': 'ophthalmology',
    'eye': 'ophthalmology',
    // Cardiology
    'cardiology': 'cardiology',
    'cardiac': 'cardiology',
    'cardiovascular': 'cardiology',
    // Neurology
    'neurology': 'neurology',
    'neuro': 'neurology',
    'neurological': 'neurology',
    // Orthopedics
    'orthopedics': 'orthopedics',
    'orthopaedics': 'orthopedics',
    'orthopedic surgery': 'orthopedics',
    'ortho': 'orthopedics',
    // Pediatrics
    'pediatrics': 'pediatrics',
    'paediatrics': 'pediatrics',
    'peds': 'pediatrics',
    'ped': 'pediatrics',
    // Pulmonology
    'pulmonology': 'pulmonology',
    'pulmonary': 'pulmonology',
    'respiratory': 'pulmonology',
    'chest': 'pulmonology',
    // Internal Medicine (also maps GP & Family Medicine)
    'internal medicine': 'internal_medicine',
    'internal_medicine': 'internal_medicine',
    'im': 'internal_medicine',
    'general medicine': 'internal_medicine',
    'general practice': 'internal_medicine',
    'gp': 'internal_medicine',
    'family medicine': 'internal_medicine',
    // Dermatology
    'dermatology': 'dermatology',
    'derm': 'dermatology',
    // OB/GYN — exact match from specialties.json: "Obstetrics & Gynecology"
    'obgyn': 'obgyn',
    'ob/gyn': 'obgyn',
    'obstetrics': 'obgyn',
    'gynecology': 'obgyn',
    'gynaecology': 'obgyn',
    'obstetrics and gynecology': 'obgyn',
    'obstetrics & gynecology': 'obgyn',
    // Psychiatry
    'psychiatry': 'psychiatry',
    'psych': 'psychiatry',
    'mental health': 'psychiatry',
    // ENT — exact match from specialties.json: "ENT (Ear, Nose, Throat)"
    'ent': 'ent',
    'ent (ear, nose, throat)': 'ent',
    'otolaryngology': 'ent',
    'ear nose throat': 'ent',
    'ear, nose & throat': 'ent',
};

/**
 * Resolve a physician specialty string to a template key.
 * Returns the template object or null if no match.
 */
function getTemplateForSpecialty(specialty) {
    if (!specialty) return null;
    const key = SPECIALTY_ALIASES[specialty.toLowerCase().trim()];
    return key ? SPECIALTY_TEMPLATES[key] : null;
}

/**
 * Format specialtyData as human-readable text for AI prompt injection.
 */
function formatSpecialtyDataForPrompt(specialtyData, templateKey) {
    if (!specialtyData || typeof specialtyData !== 'object') return '';
    const template = SPECIALTY_TEMPLATES[templateKey];
    if (!template) return '';

    const lines = [`--- ${template.label} ---`];
    for (const section of template.sections) {
        const sectionLines = [];
        for (const field of section.fields) {
            const value = specialtyData[field.key];
            if (value !== undefined && value !== null && value !== '') {
                const unit = field.unit ? ` ${field.unit}` : '';
                sectionLines.push(`  ${field.label}: ${value}${unit}`);
            }
        }
        if (sectionLines.length > 0) {
            lines.push(`[${section.title}]`);
            lines.push(...sectionLines);
        }
    }

    return lines.length > 1 ? lines.join('\n') : '';
}

/**
 * Build a compact field map string for AI extraction.
 * Returns e.g.: "va_uncorrected_od: VA Uncorrected (OD), iop_od: IOP (OD) [mmHg], ..."
 * Used to tell the AI which JSON keys are valid for specialty data extraction.
 */
function getFieldMapForPrompt(templateKey) {
    const template = SPECIALTY_TEMPLATES[templateKey];
    if (!template) return '';
    const parts = [];
    for (const section of template.sections) {
        for (const field of section.fields) {
            const unit = field.unit ? ` [${field.unit}]` : '';
            const type = field.type === 'select' ? ` (options: ${field.options.join(', ')})` : '';
            parts.push(`  "${field.key}": "${field.label}${unit}${type}"`);
        }
    }
    return `{\n${parts.join(',\n')}\n}`;
}

module.exports = {
    SPECIALTY_TEMPLATES,
    SPECIALTY_ALIASES,
    getTemplateForSpecialty,
    formatSpecialtyDataForPrompt,
    getFieldMapForPrompt,
};
