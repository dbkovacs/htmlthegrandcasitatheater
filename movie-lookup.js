/* /movie-lookup.js */
// Shared browser helpers for the TMDB-backed movie lookup (calls our own /api functions).

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function getJSON(url) {
    const res = await fetch(url);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
    return body;
}

export const searchMovies = (q) => getJSON(`/api/movie-search?q=${encodeURIComponent(q)}`);
export const movieDetails = (id) => getJSON(`/api/movie-details?id=${encodeURIComponent(id)}`);
export const onOurServices = ({ page = 1, genre = '', service = '', year = '', sort = '' } = {}) =>
    getJSON(`/api/on-our-services?page=${page}&genre=${encodeURIComponent(genre)}&service=${encodeURIComponent(service)}&year=${encodeURIComponent(year)}&sort=${encodeURIComponent(sort)}`);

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
