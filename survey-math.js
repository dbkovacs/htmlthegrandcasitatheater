/* /survey-math.js */
// Pure tally logic for the movie-night survey. No Firebase here, so it can be tested on its own.

export const DAYS = [
    { code: 'mon', label: 'Monday' },
    { code: 'tue', label: 'Tuesday' },
    { code: 'wed', label: 'Wednesday' },
    { code: 'thu', label: 'Thursday' },
    { code: 'fri', label: 'Friday' },
    { code: 'sat', label: 'Saturday' },
    { code: 'sun', label: 'Sunday' },
];

export const DAY_CODES = DAYS.map(d => d.code);
export const dayLabel = (code) => (DAYS.find(d => d.code === code) || { label: code }).label;

// Keep only well-formed answers; one answer per household.
export function cleanResponses(responses) {
    return (responses || [])
        .map(r => ({
            id: r.id,
            name: String(r.name || 'Unnamed').trim(),
            headcount: Math.max(1, parseInt(r.headcount, 10) || 1),
            availableDays: [...new Set((r.availableDays || []).filter(d => DAY_CODES.includes(d)))],
            preferredDay: r.preferredDay,
        }))
        .filter(r => r.availableDays.length > 0);
}

// Per-night counts: households and people available, households that prefer it.
export function tallyByDay(responses) {
    const rs = cleanResponses(responses);
    return DAYS.map(({ code, label }) => {
        const available = rs.filter(r => r.availableDays.includes(code));
        const preferring = rs.filter(r => r.preferredDay === code && r.availableDays.includes(code));
        return {
            code,
            label,
            households: available.length,
            people: available.reduce((s, r) => s + r.headcount, 0),
            preferredBy: preferring.length,
            availableNames: available.map(r => r.name),
            preferredNames: preferring.map(r => r.name),
            missingNames: rs.filter(r => !r.availableDays.includes(code)).map(r => r.name),
        };
    });
}

// Ranking order: most households, then most people, then most "preferred" votes.
function compare(a, b) {
    return (b.households - a.households) || (b.people - a.people) || (b.preferredBy - a.preferredBy);
}

export function bestSingleNight(responses) {
    const tally = tallyByDay(responses).filter(t => t.households > 0);
    tally.sort(compare);
    return tally;
}

// Best pair of nights: households that can make at least one of the two nights.
// A household that can make both counts once.
export function bestPairs(responses) {
    const rs = cleanResponses(responses);
    const pairs = [];
    for (let i = 0; i < DAY_CODES.length; i++) {
        for (let j = i + 1; j < DAY_CODES.length; j++) {
            const a = DAY_CODES[i], b = DAY_CODES[j];
            const covered = rs.filter(r => r.availableDays.includes(a) || r.availableDays.includes(b));
            const preferredBy = rs.filter(r => (r.preferredDay === a && r.availableDays.includes(a)) ||
                                               (r.preferredDay === b && r.availableDays.includes(b))).length;
            if (covered.length === 0) continue;
            pairs.push({
                days: [a, b],
                label: `${dayLabel(a)} + ${dayLabel(b)}`,
                households: covered.length,
                people: covered.reduce((s, r) => s + r.headcount, 0),
                preferredBy,
                missingNames: rs.filter(r => !covered.includes(r)).map(r => r.name),
            });
        }
    }
    pairs.sort(compare);
    return pairs;
}

export function summary(responses) {
    const rs = cleanResponses(responses);
    return {
        households: rs.length,
        people: rs.reduce((s, r) => s + r.headcount, 0),
    };
}

/* Build Timestamp: 12/28/2026, 11:30:00 AM MST */
