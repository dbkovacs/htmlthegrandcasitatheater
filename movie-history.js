/* /movie-history.js */
// Matches movies from search/browse against our own movie-night history (the "movies" collection,
// which anyone can read) so posters can carry WATCHED / COMING UP / SUGGESTED banners.
// Older entries were typed by hand ("Goonies - 1985", "Beetlejuice - original"), so titles are
// matched loosely; newer entries carry the TMDB id and match exactly.

// Normalize a title for comparison: lowercase, drop " - anything", years, "the", punctuation and spaces.
export function normTitle(t) {
    return String(t || '')
        .toLowerCase()
        .replace(/\s+-\s+.*$/, '')            // "Goonies - 1985" -> "goonies"
        .replace(/\((19|20)\d{2}\)/g, '')       // "(1985)"
        .replace(/\b(19|20)\d{2}\b/g, '')
        .replace(/&/g, 'and')
        .replace(/^the\s+/, '')
        .replace(/[^a-z0-9]/g, '');
}

function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
        const cur = [i];
        for (let j = 1; j <= n; j++) {
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        prev = cur;
    }
    return prev[n];
}

export function titlesMatch(a, b) {
    const x = normTitle(a), y = normTitle(b);
    if (!x || !y) return false;
    if (x === y) return true;
    // Allow small typos on longer titles only, so "Jaws" never matches "Jaws 2".
    if (Math.min(x.length, y.length) < 10) return false;
    return 1 - levenshtein(x, y) / Math.max(x.length, y.length) >= 0.85;
}

// Year typed into an old title ("Goonies - 1985") helps tell remakes apart.
function typedYear(t) {
    const m = String(t || '').match(/\b(19|20)\d{2}\b/);
    return m ? m[0] : null;
}

// entries: movie-night records [{ movieTitle, status, showDate, tmdbId?, movieYear? }]
// Returns { status: 'watched'|'scheduled'|'suggested', date } or null.
export function historyFor(movie, entries, today = new Date()) {
    const day = new Date(today); day.setHours(0, 0, 0, 0);
    const hits = (entries || []).filter(e => {
        if (e.tmdbId && movie.id) return Number(e.tmdbId) === Number(movie.id);
        if (!titlesMatch(e.movieTitle, movie.title)) return false;
        const y = e.movieYear || typedYear(e.movieTitle);
        return !(y && movie.year && String(y) !== String(movie.year));
    });
    if (!hits.length) return null;
    const approved = hits.filter(e => e.status === 'Approved' && e.showDate);
    const past = approved.filter(e => new Date(e.showDate + 'T00:00:00') < day).sort((a, b) => b.showDate.localeCompare(a.showDate));
    if (past.length) return { status: 'watched', date: past[0].showDate };
    const upcoming = approved.sort((a, b) => a.showDate.localeCompare(b.showDate));
    if (upcoming.length) return { status: 'scheduled', date: upcoming[0].showDate };
    const pend = hits.filter(e => e.status === 'pending');
    if (pend.length) return { status: 'suggested', date: null, docId: pend[0].docId, ownerUid: pend[0].ownerUid || null };
    return null;
}

let cache = null;
// Load all movie-night records once per page (the movies collection is publicly readable).
export async function loadHistory() {
    if (cache) return cache;
    cache = (async () => {
        try {
            const { db } = await import('./firebase-config.js');
            const { collection, getDocs } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
            const snap = await getDocs(collection(db, 'movies'));
            return snap.docs.map(d => ({ docId: d.id, ...d.data() }));
        } catch (err) {
            console.error('Could not load movie-night history:', err);
            return [];
        }
    })();
    return cache;
}

export function fmtDate(iso) {
    if (!iso) return '';
    return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* Build Timestamp: 12/28/2026, 12:50:00 PM MST */
