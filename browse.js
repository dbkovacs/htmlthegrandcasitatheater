/* /browse.js */
import { onOurServices, searchMovies, movieDetails, availabilityTags, posterImg, esc, ratingBadge, contentNotes, historyRibbon } from './movie-lookup.js';
import { toggleVote, myVotes } from './movie-votes.js';
import { loadHistory, historyFor, fmtDate } from './movie-history.js';
import { db, auth } from './firebase-config.js';
import { doc, deleteDoc } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
let myUid = null;
onAuthStateChanged(auth, (u) => { myUid = u ? u.uid : null; });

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

function card(m) {
    m = withOfficial(m);
    const h = historyFor(m, history);
    return `
        <div class="bg-brand-card rounded-lg border-2 ${h && h.status === 'watched' ? 'border-red-700/40 opacity-80' : 'border-yellow-300/10'} hover:border-yellow-300/40 hover:opacity-100 transition p-2 flex flex-col">
            <div class="relative">${posterImg(m.poster, m.title, 'w-full aspect-[2/3] h-auto')}${historyRibbon(h, fmtDate)}</div>
            <p class="font-cinzel text-brand-gold mt-2 leading-tight">${esc(m.title)}</p>
            <p class="text-xs text-gray-400 flex items-center gap-1.5 flex-wrap">${ratingBadge(m.certification)}<span>${[m.year, m.rating ? m.rating + '/10' : null].filter(Boolean).map(esc).join(' | ')}</span></p>
            ${availabilityTags(m.availability)}
            ${contentNotes(m)}
            <p class="text-xs text-gray-400 mt-2 line-clamp-3" title="${esc(m.overview)}">${esc(m.overview)}</p>
            <a href="signups.html?tmdb=${encodeURIComponent(m.id)}" class="btn-velvet primary text-xs py-1 px-2 text-center block" style="margin-top:auto;padding-top:.35rem">${h && h.status === 'watched' ? 'Suggest Again' : 'Suggest This'}</a>
        </div>`;
}

// --- Suggested: pending suggestions from the family, with a Vote button ---
function voteButton(docId) {
    const voted = myVotes().has(docId);
    return `<button type="button" class="vote-btn btn-velvet ${voted ? '' : 'primary'} text-xs py-1 px-2 w-full" data-id="${esc(docId)}" style="margin-top:auto">${voted ? 'Voted &#10003; (tap to undo)' : 'Vote for This'}</button>`;
}

function suggestedCard(m, e) {
    return `
        <div class="bg-brand-card rounded-lg border-2 border-amber-500/30 hover:border-yellow-300/50 transition p-2 flex flex-col">
            <div class="relative">${posterImg(m.poster, m.title, 'w-full aspect-[2/3] h-auto')}${historyRibbon({ status: 'suggested' }, () => '')}</div>
            <p class="font-cinzel text-brand-gold mt-2 leading-tight">${esc(m.title)}</p>
            <p class="text-xs text-gray-400 flex items-center gap-1.5 flex-wrap">${ratingBadge(m.certification)}<span>${[m.year, m.rating ? m.rating + '/10' : null].filter(Boolean).map(esc).join(' | ')}</span></p>
            ${m.availability ? availabilityTags(m.availability) : ''}
            ${contentNotes(m)}
            <p class="text-xs text-gray-300 mt-2">Suggested by <span class="text-brand-gold">${esc(e.hostName || 'family')}</span></p>
            ${e.greeting ? `<p class="text-xs text-gray-400 italic line-clamp-2">"${esc(e.greeting)}"</p>` : ''}
            <div class="mt-2 space-y-1" style="margin-top:auto;padding-top:.5rem">${voteButton(e.docId)}${myUid && e.ownerUid === myUid ? `<button type="button" class="unsuggest-btn btn-velvet text-xs py-1 px-2 w-full" data-id="${esc(e.docId)}">Remove my suggestion</button>` : ''}</div>
        </div>`;
}

async function loadSuggested() {
    const mySeq = ++seq;
    loading = true;
    grid.innerHTML = '';
    moreBtn.classList.add('hidden');
    statusEl.textContent = 'Loading suggestions...';
    const pending = history.filter(e => e.status === 'pending')
        .sort((a, b) => (a.submittedAt?.toMillis?.() || 0) - (b.submittedAt?.toMillis?.() || 0));
    const cards = await Promise.all(pending.map(async e => {
        let m = { title: e.movieTitle, poster: e.posterURL || null, year: e.movieYear || null, certification: e.certification || null, contentFlags: e.contentFlags || [], imdbId: e.imdbId || null };
        if (e.tmdbId) { try { m = { ...m, ...(await movieDetails(e.tmdbId)) }; } catch { /* keep stored info */ } }
        if (e.mpaReason) m.mpaReason = e.mpaReason;
        return suggestedCard(m, e);
    }));
    if (mySeq !== seq) return;
    loading = false;
    grid.innerHTML = cards.join('');
    statusEl.textContent = pending.length
        ? `${pending.length} suggestion${pending.length === 1 ? '' : 's'} so far. One vote per household per movie.`
        : 'No suggestions yet. Search above and be the first!';
}

grid.addEventListener('click', async (e) => {
    const rm = e.target.closest('.unsuggest-btn');
    if (rm) {
        if (rm.dataset.armed !== '1') { rm.dataset.armed = '1'; rm.textContent = 'Tap again to remove'; return; }
        rm.disabled = true; rm.textContent = 'Removing...';
        try {
            await deleteDoc(doc(db, 'movies', rm.dataset.id));
            history = history.filter(h => h.docId !== rm.dataset.id);
            loadSuggested();
        } catch (err) { console.error(err); rm.disabled = false; rm.dataset.armed = ''; rm.textContent = 'Could not remove'; }
        return;
    }
    const btn = e.target.closest('.vote-btn');
    if (!btn) return;
    btn.disabled = true;
    const original = btn.innerHTML;
    btn.textContent = 'Saving...';
    const result = await toggleVote(btn.dataset.id);
    if (result === 'error') { btn.textContent = 'Could not save - try again'; btn.disabled = false; return; }
    btn.outerHTML = voteButton(btn.dataset.id);
    if (result === null) { /* cancelled or not on list: button restored */ }
    void original;
});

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
        grid.insertAdjacentHTML('beforeend', (data.results || []).map(card).join(''));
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
        grid.innerHTML = (results || []).map(card).join('');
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
        <p class="text-sm text-gray-300 mt-1">Vote for the movies already suggested below, or search for one of your own and tap "Suggest This". Your phone number is remembered, so voting is one tap.</p>`;
    w.classList.remove('hidden');
}
loadHistory().then(h => {
    history = h;
    if (fromSurvey && h.some(e => e.status === 'pending')) {
        sort = 'suggested';
        sortChips.forEach(b => b.classList.toggle('active', b.dataset.sort === 'suggested'));
    }
    load(true);
});

/* Build Timestamp: 12/28/2026, 12:40:00 PM MST */
