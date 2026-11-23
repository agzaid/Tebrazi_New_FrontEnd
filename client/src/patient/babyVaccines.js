// Baby vaccination card helpers.
//
// A baby's card is made of its VaccinationRecord rows. A row's `notes` holds
// `{"age":"2 mo","months":2,"optional":true}` so the card can group records into
// month milestones. Rows without it (older data) are grouped by the standard
// schedule when the name matches, otherwise by their scheduled date.

// WHO/CDC standard schedule — offered as a suggestion, never forced on a card.
export const STANDARD_VACCINES = [
    { name: 'BCG', age: 'At birth', months: 0 }, { name: 'Hepatitis B (HepB)', age: 'At birth', months: 0 },
    { name: 'DTaP (Dose 1)', age: '2 mo', months: 2 }, { name: 'IPV - Polio (Dose 1)', age: '2 mo', months: 2 },
    { name: 'Hib (Dose 1)', age: '2 mo', months: 2 }, { name: 'PCV13 (Dose 1)', age: '2 mo', months: 2 },
    { name: 'Rotavirus (Dose 1)', age: '2 mo', months: 2 }, { name: 'DTaP (Dose 2)', age: '4 mo', months: 4 },
    { name: 'IPV - Polio (Dose 2)', age: '4 mo', months: 4 }, { name: 'Hib (Dose 2)', age: '4 mo', months: 4 },
    { name: 'PCV13 (Dose 2)', age: '4 mo', months: 4 }, { name: 'Rotavirus (Dose 2)', age: '4 mo', months: 4 },
    { name: 'DTaP (Dose 3)', age: '6 mo', months: 6 }, { name: 'Hib (Dose 3)', age: '6 mo', months: 6 },
    { name: 'PCV13 (Dose 3)', age: '6 mo', months: 6 }, { name: 'Influenza (Annual)', age: '6 mo', months: 6 },
    { name: 'MMR (Dose 1)', age: '12 mo', months: 12 }, { name: 'Varicella (Dose 1)', age: '12 mo', months: 12 },
    { name: 'Hepatitis A (Dose 1)', age: '12 mo', months: 12 }, { name: 'DTaP (Dose 4)', age: '15-18 mo', months: 16 },
    { name: 'MMR (Dose 2)', age: '4-6 yr', months: 48 }, { name: 'DTaP (Dose 5)', age: '4-6 yr', months: 48 },
    { name: 'IPV - Polio (Dose 4)', age: '4-6 yr', months: 48 }, { name: 'Varicella (Dose 2)', age: '4-6 yr', months: 48 },
    { name: 'Hepatitis A (Dose 2)', age: '18-23 mo', months: 20, optional: true },
    { name: 'PCV13 (Dose 4)', age: '12-15 mo', months: 14, optional: true },
    { name: 'Hib (Dose 4 - Booster)', age: '12-15 mo', months: 14, optional: true },
    { name: 'Influenza (Annual Repeat)', age: '12 mo+', months: 12, optional: true },
    { name: 'HPV (Dose 1)', age: '9-14 yr', months: 108, optional: true },
    { name: 'HPV (Dose 2)', age: '9-14 yr', months: 114, optional: true },
    { name: 'Meningococcal ACWY', age: '11-12 yr', months: 132, optional: true },
    { name: 'Meningococcal B', age: '16-18 yr', months: 198, optional: true },
    { name: 'Tdap (Booster)', age: '11-12 yr', months: 132, optional: true },
];

const STANDARD_BY_NAME = new Map(STANDARD_VACCINES.map(v => [v.name, v]));

export const ageLabel = (months) => {
    if (months <= 0) return 'At birth';
    if (months >= 24 && months % 12 === 0) return `${months / 12} yr`;
    return `${months} mo`;
};

export const addMonths = (dob, months) => {
    const d = new Date(dob);
    d.setMonth(d.getMonth() + months);
    return d;
};

export const encodeMeta = (age, months, optional) =>
    JSON.stringify(optional ? { age, months, optional: true } : { age, months });

const parseMeta = (record) => {
    if (typeof record.notes !== 'string' || !record.notes.startsWith('{')) return null;
    try {
        const m = JSON.parse(record.notes);
        return m && typeof m.age === 'string' && Number.isFinite(m.months) ? m : null;
    } catch { return null; }
};

const monthsSinceBirth = (dob, date) => {
    const b = new Date(dob);
    const d = new Date(date);
    return Math.max(0, (d.getFullYear() - b.getFullYear()) * 12 + (d.getMonth() - b.getMonth()));
};

const placementOf = (record, dob) => {
    const meta = parseMeta(record);
    if (meta) return { age: meta.age, months: meta.months, optional: !!meta.optional };
    const std = STANDARD_BY_NAME.get(record.vaccineName);
    if (std) return { age: std.age, months: std.months, optional: !!std.optional };
    const when = record.scheduledDate || record.givenDate;
    if (when) {
        const months = monthsSinceBirth(dob, when);
        return { age: ageLabel(months), months, optional: false };
    }
    return { age: 'Other', months: Number.MAX_SAFE_INTEGER, optional: false };
};

// Groups a baby's records into month milestones, ordered by age.
export const buildMilestones = (baby) => {
    const groups = new Map();
    for (const record of baby.vaccinations || []) {
        const p = placementOf(record, baby.dateOfBirth);
        if (!groups.has(p.age)) groups.set(p.age, { age: p.age, months: p.months, vaccines: [], optionalCount: 0 });
        const g = groups.get(p.age);
        g.vaccines.push({ ...record, optional: p.optional });
        if (p.optional) g.optionalCount += 1;
    }
    return [...groups.values()]
        .map(g => ({ ...g, optional: g.optionalCount === g.vaccines.length }))
        .sort((a, b) => a.months - b.months);
};

// Standard-schedule rows the baby's card does not contain yet, shaped for the bulk endpoint.
export const suggestedItems = (baby) => {
    const have = new Set((baby.vaccinations || []).map(r => r.vaccineName));
    return STANDARD_VACCINES
        .filter(v => !have.has(v.name))
        .map(v => ({
            vaccineName: v.name,
            doseNumber: parseInt(v.name.match(/Dose (\d)/)?.[1], 10) || 1,
            scheduledDate: addMonths(baby.dateOfBirth, v.months).toISOString(),
            notes: encodeMeta(v.age, v.months, !!v.optional),
        }));
};
