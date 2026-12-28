/* /movie-lookup.js */
// Shared browser helpers for the TMDB-backed movie lookup (calls our own /api functions).

import { contentIcon, normalizeFlags, flagLabels, flagsFromReason } from './content-icons.js';
export { flagLabels };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function getJSON(url) {
    const res = await fetch(url);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
    return body;
}

export const searchMovies = (q) => getJSON(`/api/movie-search?q=${encodeURIComponent(q)}`);
export const movieDetails = (id) => getJSON(`/api/movie-details?id=${encodeURIComponent(id)}`);
export const onOurServices = ({ page = 1, genre = '', service = '', year = '', sort = '', family = false } = {}) =>
    getJSON(`/api/on-our-services?page=${page}&genre=${encodeURIComponent(genre)}&service=${encodeURIComponent(service)}&year=${encodeURIComponent(year)}&sort=${encodeURIComponent(sort)}${family ? '&family=1' : ''}`);

// Colored tags: green = included with a subscription we pay for, amber = rent, gray = buy only.
export function availabilityTags(a) {
    if (!a) return '<span class="text-xs text-gray-500">Availability unknown</span>';
    const tag = (cls, text) => `<span class="inline-block text-xs font-semibold px-2 py-0.5 rounded-full ${cls}">${esc(text)}</span>`;
    const parts = [];
    if (a.included && a.included.length) parts.push(tag('bg-green-800/70 text-green-200 border border-green-500/50', 'Included: ' + a.included.join(', ')));
    if (a.rent && a.rent.length) parts.push(tag('bg-amber-800/60 text-amber-100 border border-amber-500/50', 'Rent: ' + a.rent.slice(0, 3).join(', ')));
    if (a.buy && a.buy.length && !(a.included && a.included.length)) parts.push(tag('bg-gray-700/70 text-gray-200 border border-gray-500/50', 'Buy: ' + a.buy.slice(0, 3).join(', ')));
    if (!parts.length) parts.push(tag('bg-red-900/50 text-red-200 border border-red-500/40', 'Not available to stream right now'));
    return `<div class="flex flex-wrap gap-1 mt-1">${parts.join('')}</div>`;
}

// --- Ratings ---
const RATING_INFO = {
    'G': { cls: 'bg-green-700 text-white', meaning: 'General audiences. Fine for all ages.' },
    'PG': { cls: 'bg-green-800 text-green-100', meaning: 'Parental guidance suggested. Some material may not suit young children.' },
    'PG-13': { cls: 'bg-amber-600 text-black', meaning: 'Parents strongly cautioned. Some material may be inappropriate under 13.' },
    'R': { cls: 'bg-red-700 text-white', meaning: 'Restricted. Adult material; under 17 needs a parent.' },
    'NC-17': { cls: 'bg-red-950 text-red-100 border border-red-400', meaning: 'Adults only.' },
};

export function ratingBadge(cert) {
    const info = RATING_INFO[cert];
    const label = cert || 'Not rated';
    const cls = info ? info.cls : 'bg-gray-600 text-gray-100';
    return `<span class="inline-block text-xs font-black px-1.5 py-0.5 rounded ${cls}" title="${esc(info ? info.meaning : 'No US rating on file')}">${esc(label)}</span>`;
}

export function ratingMeaning(cert) {
    return (RATING_INFO[cert] && RATING_INFO[cert].meaning) || 'No US rating on file. Check the Parents Guide.';
}

// Small rating icon: a bordered tile with "RATED" over the rating, colored by how mature it is.
const ICON_STYLE = {
    'G': ['#15803d', '#dcfce7'], 'PG': ['#166534', '#bbf7d0'], 'PG-13': ['#d97706', '#fef3c7'],
    'R': ['#b91c1c', '#fee2e2'], 'NC-17': ['#450a0a', '#fecaca'],
};
export function ratingIcon(cert) {
    const [bg, fg] = ICON_STYLE[cert] || ['#4b5563', '#e5e7eb'];
    const label = cert || 'NR';
    const title = cert ? `Rated ${cert}: ${ratingMeaning(cert)}` : 'Not rated';
    return `<span class="inline-flex flex-col items-center justify-center align-middle leading-none rounded-[3px] px-1 py-[2px] mr-1" style="background:${bg};color:${fg};border:1.5px solid ${fg};min-width:2.1rem" title="${esc(title)}" aria-label="${esc(title)}"><span style="font-size:6px;letter-spacing:.08em;font-weight:700">RATED</span><span style="font-size:11px;font-weight:900;letter-spacing:.02em">${esc(label)}</span></span>`;
}

// "Why it's rated" line: small icons for each content reason (tap to see the words), then Parents Guide.
// Reasons come from TMDB's community tags and the Horror genre, not the MPA's official text.
export function contentNotes(m, { long = false } = {}) {
    const guide = m.imdbId ? `<a href="https://www.imdb.com/title/${esc(m.imdbId)}/parentalguide" target="_blank" rel="noopener" class="underline hover:text-yellow-300 whitespace-nowrap">Parents Guide</a>` : '';
    // The official MPA reason (entered by David when approving) replaces the tag-based guess.
    if (m.mpaReason) {
        const ok = flagsFromReason(m.mpaReason);
        return `<div class="text-xs mt-1">
            <div class="flex flex-wrap items-center gap-1">${ok.map(k => contentIcon(k, 18)).join('')}${guide ? `<span class="ml-auto">${guide}</span>` : ''}</div>
            <p class="text-gray-200 mt-1"><span class="text-brand-gold font-semibold">Official:</span> ${esc(m.mpaReason)}</p>
        </div>`;
    }
    const keys = normalizeFlags([...(m.ratingDescriptors || []), ...(m.contentFlags || [])]);
    if (keys.length) {
        const labels = flagLabels(keys).join(', ');
        return `<details class="text-xs mt-1 group">
            <summary class="list-none flex flex-wrap items-center gap-1 cursor-pointer select-none" title="Why it's rated this way: ${esc(labels)}">
                ${keys.map(k => contentIcon(k, 18)).join('')}
                <span class="text-gray-400 ml-1 group-open:hidden">why?</span>
                ${guide ? `<span class="ml-auto">${guide}</span>` : ''}
            </summary>
            <p class="text-red-200 mt-1">${esc(labels)}.</p>
        </details>`;
    }
    if (isAdultRating(m.certification)) {
        return `<p class="text-xs text-amber-300 mt-1">Rated ${esc(m.certification)}: no details tagged, so check before picking. ${guide}</p>`;
    }
    return long
        ? `<p class="text-xs text-gray-400 mt-1">No content warnings tagged. Tags can be incomplete. ${guide}</p>`
        : (guide ? `<p class="text-xs text-gray-400 mt-1">${guide}</p>` : '');
}

export const isAdultRating = (cert) => cert === 'R' || cert === 'NC-17';

// Diagonal banner across a poster: WATCHED / COMING UP / SUGGESTED.
export function historyRibbon(h, fmt) {
    if (!h) return '';
    const styles = {
        watched: ['WATCHED', 'bg-red-700/95 text-white'],
        scheduled: ['COMING UP', 'bg-green-700/95 text-white'],
        suggested: ['SUGGESTED', 'bg-amber-500/95 text-black'],
    }[h.status];
    if (!styles) return '';
    const subText = h.by ? h.by : (h.date ? fmt(h.date) : '');
    const sub = subText ? `<span class="block text-[10px] font-semibold tracking-normal normal-case truncate px-8">${esc(subText)}</span>` : '';
    return `<div class="pointer-events-none absolute inset-0 overflow-hidden rounded">
        <div class="absolute top-[22%] -left-[30%] w-[160%] -rotate-[30deg] text-center font-black tracking-widest text-sm py-1 shadow-lg ${styles[1]}">${styles[0]}${sub}</div>
    </div>`;
}

export function howWeWatch(a) {
    if (!a) return 'unknown';
    if (a.included && a.included.length) return 'included';
    if (a.rent && a.rent.length) return 'rent';
    if (a.buy && a.buy.length) return 'buy';
    return 'unavailable';
}

export function posterImg(url, title, cls = 'w-12 h-[72px]') {
    return url
        ? `<img src="${esc(url)}" alt="${esc(title)}" class="${cls} object-cover rounded" loading="lazy">`
        : `<div class="${cls} rounded bg-black/40 flex items-center justify-center text-[10px] text-gray-500 text-center p-1">${esc(title)}</div>`;
}

/* Build Timestamp: 12/28/2026, 11:30:00 AM MST */
