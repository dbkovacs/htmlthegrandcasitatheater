/* /browse.js */
import { onOurServices, availabilityTags, posterImg, esc } from './movie-lookup.js';

const grid = document.getElementById('grid');
const statusEl = document.getElementById('status');
const moreBtn = document.getElementById('more');
const serviceSel = document.getElementById('service');
const genreSel = document.getElementById('genre');

let page = 0;
let totalPages = 1;
let loading = false;
let seq = 0;

function card(m) {
    return `
        <div class="bg-brand-card rounded-lg border-2 border-yellow-300/10 hover:border-yellow-300/40 transition p-2 flex flex-col">
            ${posterImg(m.poster, m.title, 'w-full aspect-[2/3] h-auto')}
            <p class="font-cinzel text-brand-gold mt-2 leading-tight">${esc(m.title)}</p>
            <p class="text-xs text-gray-400">${[m.year, m.rating ? m.rating + '/10' : null].filter(Boolean).map(esc).join(' | ')}</p>
            ${availabilityTags(m.availability)}
            <p class="text-xs text-gray-400 mt-2 line-clamp-3" title="${esc(m.overview)}">${esc(m.overview)}</p>
            <a href="signups.html?tmdb=${encodeURIComponent(m.id)}" class="btn-velvet primary text-xs py-1 px-2 mt-auto pt-1 text-center block" style="margin-top:.75rem">Suggest This</a>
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
        const data = await onOurServices({ page: page + 1, genre: genreSel.value, service: serviceSel.value });
        if (mySeq !== seq) return;
        page = data.page;
        totalPages = data.totalPages;
        grid.insertAdjacentHTML('beforeend', (data.results || []).map(card).join(''));
        // A page can come back empty after filtering out titles not on our services; keep going.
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

serviceSel.addEventListener('change', () => load(true));
genreSel.addEventListener('change', () => load(true));
moreBtn.addEventListener('click', () => load(false));

const ts = document.getElementById('build-timestamp');
if (ts) ts.textContent = `Build: ${new Date().toLocaleString()}`;
load(true);

/* Build Timestamp: 12/28/2026, 11:30:00 AM MST */
