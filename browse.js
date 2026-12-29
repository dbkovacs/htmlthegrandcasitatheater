/* /browse.js */
import { onOurServices, searchMovies, movieDetails, availabilityTags, posterImg, esc, ratingBadge, contentNotes, historyRibbon } from './movie-lookup.js';
import { pick, unpick, loadFans, namesFor, myPicks, me, forgetName, MAX_PICKS } from './picks.js';
import { loadHistory, historyFor, fmtDate } from './movie-history.js';
import { auth } from './firebase-config.js';
import { onAuthStateChanged, signInAnonymously } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
let myUid = null;
let fans = {};               // picks per suggestion: { docId: [{ uid, firstName }] }
const cardData = new Map(); // movies on screen, by TMDB id
onAuthStateChanged(auth, (u) => { myUid = u ? u.uid : null; if (fansReady) redraw(); });
let fansReady = false;

const grid = document.getElementById('grid');
const statusEl = document.getElementById('status');
const moreBtn = document.getElementById('more');
const serviceSel = document.getElementById('service');
const genreSel = document.getElementById('genre');
const searchInput = document.getElementById('search');
const controls = document.getElementById('browse-controls');
const yearChips = document.getElementById('year-chips');
const sortChips = [...document.querySelectorAll('.sort-chip')];

let page = 0;
let totalPages = 1;
let loading = false;
let seq = 0;
let sort = '';
let year = '';
let family = false;
let history = [];
const familyChip = document.getElementById('family-chip');

// Year buttons: this year and the two before it.
const thisYear = new Date().getFullYear();
yearChips.innerHTML = [thisYear, thisYear - 1, thisYear - 2]
    .map(y => `<button type="button" class="chip year-chip" data-year="${y}">${y}</button>`).join('');
const yearButtons = [...yearChips.querySelectorAll('.year-chip')];

// If David entered an official MPA reason for this movie (matched by TMDB id), show it.
function withOfficial(m) {
    const e = history.find(x => x.mpaReason && x.tmdbId && Number(x.tmdbId) === Number(m.id));
    return e ? { ...m, mpaReason: e.mpaReason } : m;
}

// The open suggestion for this movie, if any (a watched movie can be suggested again).
function pendingFor(m) { return historyFor(m, history.filter(e => e.status === 'pending')); }

function card(m, forcedPend = null) {
    m = withOfficial(m);
    if (m.id) cardData.set(String(m.id), m);
    const h = historyFor(m, history);
    const pend = forcedPend || pendingFor(m);
    if (pend) pend.by = namesFor(fans[pend.docId]) || null;
    if (h && h.status === 'suggested' && pend) h.by = pend.by;
    return `
        <div class="bg-brand-card rounded-lg border-2 ${h && h.status === 'watched' ? 'border-red-700/40 opacity-80' : h && h.status === 'suggested' ? 'border-amber-500/30' : 'border-yellow-300/10'} hover:border-yellow-300/40 hover:opacity-100 transition p-2 flex flex-col">
            <div class="relative">${posterImg(m.poster, m.title, 'w-full aspect-[2/3] h-auto')}${historyRibbon(h, fmtDate)}</div>
            <p class="font-cinzel text-brand-gold mt-2 leading-tight">${esc(m.title)}</p>
            <p class="text-xs text-gray-400 flex items-center gap-1.5 flex-wrap">${ratingBadge(m.certification)}<span>${[m.year, m.rating ? m.rating + '/10' : null].filter(Boolean).map(esc).join(' | ')}</span></p>
            ${m.availability ? availabilityTags(m.availability) : ''}
            ${contentNotes(m)}
            ${pend && pend.by ? `<p class="text-xs text-gray-300 mt-2">Suggested by <span class="text-brand-gold">${esc(pend.by)}</span></p>` : ''}
            <p class="text-xs text-gray-400 mt-2 line-clamp-3" title="${esc(m.overview || '')}">${esc(m.overview || '')}</p>
            <div style="margin-top:auto;padding-top:.5rem">${pickButton(m, h, pend)}</div>
        </div>`;
}

// One button for everything: suggest a new movie, add your name to one already suggested,
// or take your pick back.
function pickButton(m, h, pend) {
    const base = 'pick-btn btn-velvet text-xs py-1 px-2 w-full';
    const data = `data-tmdb="${esc(m.id || '')}" data-doc="${esc(pend ? pend.docId : '')}"`;
    if (!pend && h && h.status === 'scheduled') return `<button type="button" class="btn-velvet text-xs py-1 px-2 w-full" disabled>Coming up ${esc(fmtDate(h.date))}</button>`;
    const mine = pend && (fans[pend.docId] || []).some(f => f.uid === myUid);
    if (mine) return `<button type="button" class="${base}" ${data} data-mine="1">Picked &#10003; (tap to remove)</button>`;
    const full = picked().length >= MAX_PICKS;
    const label = pend ? 'Pick This Too' : h && h.status === 'watched' ? 'Suggest Again' : 'Suggest This';
    return `<button type="button" class="${base} ${full ? '' : 'primary'}" ${data} ${full ? 'data-full="1"' : ''}>${full ? 'All 5 picks used' : label}</button>`;
}

function picked() {
    const pendingIds = new Set(history.filter(e => e.status === 'pending').map(e => e.docId));
    return myUid ? myPicks(fans, myUid, pendingIds) : [];
}

function renderMyPicks() {
    const box = document.getElementById('my-picks');
    const ids = picked();
    const who = me().firstName;
    if (!ids.length && !who) { box.classList.add('hidden'); return; }
    const titles = ids.map(id => history.find(e => e.docId === id)?.movieTitle).filter(Boolean);
    box.innerHTML = `<p><span class="font-cinzel text-brand-gold">${who ? esc(who) + "'s picks" : 'Your picks'}: ${ids.length} of ${MAX_PICKS}</span>${titles.length ? ` <span class="text-gray-300">(${titles.map(esc).join(', ')})</span>` : ''}</p>
        ${who ? `<p class="text-xs text-gray-400 mt-1">Not ${esc(who)}? <button type="button" id="not-me" class="underline hover:text-yellow-300">Change name</button></p>` : ''}`;
    box.classList.remove('hidden');
    document.getElementById('not-me')?.addEventListener('click', () => { forgetName(); renderMyPicks(); });
}

// --- Suggested: everything the family has picked so far ---
const detailsCache = new Map();
async function loadSuggested() {
    const mySeq = ++seq;
    loading = true;
    grid.innerHTML = '';
    moreBtn.classList.add('hidden');
    statusEl.textContent = 'Loading suggestions...';
    const pending = history.filter(e => e.status === 'pending')
        .sort((a, b) => (fans[b.docId] || []).length - (fans[a.docId] || []).length
            || (a.submittedAt?.toMillis?.() || 0) - (b.submittedAt?.toMillis?.() || 0));
    const cards = await Promise.all(pending.map(async e => {
        let m = { id: e.tmdbId || null, title: e.movieTitle, poster: e.posterURL || null, year: e.movieYear || null, certification: e.certification || null, contentFlags: e.contentFlags || [], imdbId: e.imdbId || null };
        if (e.tmdbId) {
            try {
                if (!detailsCache.has(e.tmdbId)) detailsCache.set(e.tmdbId, await movieDetails(e.tmdbId));
                m = { ...m, ...detailsCache.get(e.tmdbId) };
            } catch { /* keep stored info */ }
        }
        if (e.mpaReason) m.mpaReason = e.mpaReason;
        return card(m, { status: 'suggested', docId: e.docId, ownerUid: e.ownerUid || null });
    }));
    if (mySeq !== seq) return;
    loading = false;
    grid.innerHTML = cards.join('');
    statusEl.textContent = pending.length
        ? `${pending.length} movie${pending.length === 1 ? '' : 's'} suggested so far. Tap "Pick This Too" to add your name.`
        : 'No suggestions yet. Search above and be the first!';
}

// Re-draw what's on screen after a pick changes (keeps the page and scroll position).
function redraw() {
    renderMyPicks();
    if (sort === 'suggested' && !searchInput.value.trim()) return loadSuggested();
    grid.querySelectorAll('.pick-btn').forEach(btn => {
        const cardEl = btn.closest('.bg-brand-card');
        const m = cardData.get(btn.dataset.tmdb);
        if (cardEl && m) cardEl.outerHTML = card(m);
    });
}

grid.addEventListener('click', async (e) => {
    const btn = e.target.closest('.pick-btn');
    if (!btn || btn.disabled) return;
    if (btn.dataset.full === '1') { statusEl.textContent = `You've used all ${MAX_PICKS} picks. Tap "Picked" on one of yours to free up a pick.`; return; }
    const docId = btn.dataset.doc || null;
    const entry = docId ? history.find(x => x.docId === docId) : null;
    if (btn.dataset.mine === '1') {
        if (btn.dataset.armed !== '1') { btn.dataset.armed = '1'; btn.textContent = 'Tap again to remove'; return; }
        btn.disabled = true; btn.textContent = 'Removing...';
        const ok = await unpick({ docId, ownerUid: entry?.ownerUid, fans: fans[docId] });
        if (!ok) { btn.disabled = false; btn.dataset.armed = ''; btn.textContent = 'Could not remove - try again'; return; }
        fans[docId] = (fans[docId] || []).filter(f => f.uid !== myUid);
        if (entry && entry.ownerUid === myUid && !fans[docId].length) history = history.filter(x => x.docId !== docId);
        return redraw();
    }
    btn.disabled = true; btn.textContent = 'Saving...';
    let movie = cardData.get(btn.dataset.tmdb) || {};
    if (!docId && movie.id) {
        try { movie = { ...movie, ...(detailsCache.get(movie.id) || await movieDetails(movie.id)) }; } catch { /* use what the card has */ }
    }
    const res = await pick({ movie, pendingDocId: docId, pickedCount: picked().length });
    if (!res.ok) {
        btn.disabled = false;
        btn.innerHTML = { limit: 'All 5 picks used', unavailable: "Can't be streamed right now", 'not-listed': 'Number not on the family list', error: 'Could not save - try again' }[res.reason] || pickButtonLabel(btn);
        return;
    }
    myUid = auth.currentUser.uid;
    if (res.created) history.push({ docId: res.docId, status: 'pending', tmdbId: movie.id, movieTitle: movie.title, movieYear: movie.year || null, ownerUid: myUid, hostName: me().firstName });
    (fans[res.docId] = fans[res.docId] || []).push({ uid: myUid, firstName: me().firstName });
    redraw();
});
function pickButtonLabel(btn) { return btn.dataset.doc ? 'Pick This Too' : 'Suggest This'; }

async function load(reset) {
    if (sort === 'suggested') return loadSuggested();
    if (loading && !reset) return;
    const mySeq = reset ? ++seq : seq;
    if (reset) { page = 0; totalPages = 1; grid.innerHTML = ''; }
    loading = true;
    statusEl.textContent = 'Loading...';
    moreBtn.classList.add('hidden');
    try {
        const data = await onOurServices({ page: page + 1, genre: genreSel.value, service: serviceSel.value, year, sort, family });
        if (mySeq !== seq) return;
        page = data.page;
        totalPages = data.totalPages;
        grid.insertAdjacentHTML('beforeend', (data.results || []).map(m => card(m)).join(''));
        // A page can come back thin after filtering out titles not on our services; keep going.
        if (grid.children.length < 10 && page < totalPages) { loading = false; return load(false); }
        statusEl.textContent = grid.children.length ? '' : 'Nothing found for that combination.';
        if (page < totalPages) moreBtn.classList.remove('hidden');
    } catch (err) {
        console.error(err);
        if (mySeq === seq) statusEl.textContent = 'Could not load movies right now. Please try again later.';
    } finally {
        if (mySeq === seq) loading = false;
    }
}

// --- Search any movie (all of TMDB, not just our services) ---
let searchTimer = null;
async function runSearch(q) {
    const mySeq = ++seq;
    loading = false;
    grid.innerHTML = '';
    moreBtn.classList.add('hidden');
    statusEl.textContent = 'Searching...';
    try {
        const { results } = await searchMovies(q);
        if (mySeq !== seq) return;
        grid.innerHTML = (results || []).map(m => card(m)).join('');
        statusEl.textContent = results && results.length
            ? `Results for "${q}" (only movies we can stream, rent or buy)`
            : `No streamable movies found for "${q}".`;
    } catch (err) {
        console.error(err);
        if (mySeq === seq) statusEl.textContent = 'Search is unavailable right now. Please try again later.';
    }
}

searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const q = searchInput.value.trim();
    controls.classList.toggle('opacity-40', q.length >= 2);
    if (q.length < 2) { if (q.length === 0) load(true); return; }
    searchTimer = setTimeout(() => runSearch(q), 350);
});

function clearSearch() {
    if (searchInput.value) { searchInput.value = ''; controls.classList.remove('opacity-40'); }
}

// --- Quick buttons ---
sortChips.forEach(btn => btn.addEventListener('click', () => {
    sort = btn.dataset.sort;
    sortChips.forEach(b => b.classList.toggle('active', b === btn));
    clearSearch();
    load(true);
}));

yearButtons.forEach(btn => btn.addEventListener('click', () => {
    year = year === btn.dataset.year ? '' : btn.dataset.year;   // click again to clear
    yearButtons.forEach(b => b.classList.toggle('active', b.dataset.year === year));
    clearSearch();
    load(true);
}));

serviceSel.addEventListener('change', () => { clearSearch(); load(true); });
genreSel.addEventListener('change', () => { clearSearch(); load(true); });
moreBtn.addEventListener('click', () => load(false));

familyChip.addEventListener('click', () => {
    family = !family;
    familyChip.classList.toggle('active', family);
    clearSearch();
    load(true);
});

const ts = document.getElementById('build-timestamp');
if (ts) ts.textContent = `Build: ${new Date().toLocaleString()}`;
// Load our movie-night history first so posters can show WATCHED / COMING UP banners.
// Arriving from the survey: say thanks and open the Suggested view so they can vote right away.
const fromSurvey = new URLSearchParams(location.search).get('from') === 'survey';
if (fromSurvey) {
    let who = '';
    try { who = JSON.parse(localStorage.getItem('casita.householdName') || '""'); } catch { /* ignore */ }
    const w = document.getElementById('welcome');
    w.innerHTML = `<p class="font-cinzel text-xl text-brand-gold">Thanks${who ? ', ' + esc(who) : ''}! Your nights are saved.</p>
        <p class="text-sm text-gray-300 mt-1">Now pick up to 5 movies. Tap "Pick This Too" on ones already suggested below, or search for your own and tap "Suggest This". David will choose the movie and night, then send an invitation.</p>`;
    w.classList.remove('hidden');
}
// Anonymous sign-in gives this device an id, so it can see and remove its own picks.
(async () => { await auth.authStateReady?.(); if (!auth.currentUser) await signInAnonymously(auth); })().catch(err => console.warn('Anonymous sign-in failed:', err));
Promise.all([loadHistory(), loadFans()]).then(([h, f]) => {
    history = h;
    fans = f;
    fansReady = true;
    renderMyPicks();
    const wantSuggested = new URLSearchParams(location.search).get('view') === 'suggested';
    if ((fromSurvey || wantSuggested) && h.some(e => e.status === 'pending')) {
        sort = 'suggested';
        sortChips.forEach(b => b.classList.toggle('active', b.dataset.sort === 'suggested'));
    }
    load(true);
});

/* Build Timestamp: 12/28/2026, 12:40:00 PM MST */
