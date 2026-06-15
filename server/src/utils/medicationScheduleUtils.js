/**
 * Medication Schedule Utilities
 *
 * Shared helpers for parsing medication frequency strings and
 * computing default dose times. Used by both the reminders and
 * prescriptions routes.
 */

/**
 * Parse medication frequency string and return dose schedule info.
 * @param {string} frequency - e.g. "BID", "3 times a day", "every 8 hours", "twice daily"
 * @returns {{ dosesPerDay: number, intervalHours: number }}
 */
function parseFrequency(frequency) {
    const freq = frequency.toLowerCase().trim();
    let dosesPerDay = 1;

    if (/every\s*(\d+)\s*h/i.test(freq)) {
        const hours = parseInt(freq.match(/every\s*(\d+)\s*h/i)[1]);
        dosesPerDay = Math.round(24 / hours);
    } else if (/(\d+)\s*times?\s*(a\s*day|daily|\/\s*day)/i.test(freq)) {
        dosesPerDay = parseInt(freq.match(/(\d+)\s*times?/i)[1]);
    } else if (/three\s*times|thrice|t\.?i\.?d/i.test(freq)) {
        dosesPerDay = 3;
    } else if (/twice|two\s*times|b\.?i\.?d|2\s*x/i.test(freq)) {
        dosesPerDay = 2;
    } else if (/four\s*times|q\.?i\.?d|4\s*x/i.test(freq)) {
        dosesPerDay = 4;
    } else if (/once|one\s*time|o\.?d|1\s*x/i.test(freq)) {
        dosesPerDay = 1;
    }

    // Clamp to reasonable range
    dosesPerDay = Math.max(1, Math.min(dosesPerDay, 12));
    const intervalHours = Math.round(24 / dosesPerDay);

    return { dosesPerDay, intervalHours };
}

/**
 * Get default dose times based on number of doses per day.
 * Returns medically sensible defaults for common schedules.
 * @param {number} dosesPerDay
 * @returns {string[]} Array of "HH:mm" strings
 */
function getDefaultDoseTimes(dosesPerDay) {
    switch (dosesPerDay) {
        case 1: return ['08:00'];
        case 2: return ['08:00', '20:00'];
        case 3: return ['08:00', '14:00', '20:00'];
        case 4: return ['08:00', '12:00', '18:00', '22:00'];
        default: {
            // 5+ doses: evenly spaced starting from 08:00
            const times = [];
            const intervalHours = 24 / dosesPerDay;
            for (let i = 0; i < dosesPerDay; i++) {
                const totalMinutes = (8 * 60 + i * intervalHours * 60) % (24 * 60);
                const h = Math.floor(totalMinutes / 60);
                const m = Math.round(totalMinutes % 60);
                times.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
            }
            return times;
        }
    }
}

module.exports = { parseFrequency, getDefaultDoseTimes };
