/* /browse.js */
import { onOurServices, searchMovies, availabilityTags, posterImg, esc } from './movie-lookup.js';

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

// Year buttons: this year and the two before it.
const thisYear = new Date().getFullYear();
yearChips.innerHTML = [thisYear, thisYear - 1, thisYear - 2]
    .map(y => `<button type="button" class="chip year-chip" data-year="${y}">${y}</button>`).join('');
const yearButtons = [...yearChips.querySelectorAll('.year-chip')];

function card(m) {
    return `
        <div class="bg-brand-card rounded-lg border-2 border-yellow-300/10 hover:border-yellow-300/40 transition p-2 flex flex-col">
            ${posterImg(m.poster, m.title, 'w-full aspect-[2/3] h-auto')}
            <p class="font-cinzel text-brand-gold mt-2 leading-tight">${esc(m.title)}</p>
            <p class="text-xs text-gray-400">${[m.year, m.rating ? m.rating + '/10' : null].filter(Boolean).map(esc).join(' | ')}</p>
            ${availabilityTags(m.availability)}
            <p class="text-xs text-gray-400 mt-2 line-clamp-3" title="${esc(m.overview)}">${esc(m.overview)}</p>
            <a href="signups.html?tmdb=${encodeURIComponent(m.id)}" class="btn-velvet primary text-xs py-1 px-2 text-center block" style="margin-top:auto;padding-top:.35rem">Suggest This</a>
        </div>`;
}

async function load(reset) {
    if (loading && !reset) return;
    const mySeq = reset ? ++seq : seq;
    if (reset) { page = 0; totalPages = 1; grid.innerHTML = ''; }
    loading = true;
    statusEl.textContent = 'Loading...';
    moreBtn.classList.add('hidden');
    try {
        const data = await onOurServices({ page: page + 1, genre: genreSel.value, service: serviceSel.value, year, sort });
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
        statusEl.textContent = results && results.length ? `Results for "${q}"` : `No movies found for "${q}".`;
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

const ts = document.getElementById('build-timestamp');
if (ts) ts.textContent = `Build: ${new Date().toLocaleString()}`;
load(true);

/* Build Timestamp: 12/28/2026, 12:40:00 PM MST */
