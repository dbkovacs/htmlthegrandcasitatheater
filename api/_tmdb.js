/* /api/_tmdb.js */
// Shared helpers for the movie lookup functions. Files starting with "_" are not exposed as endpoints.
// Movie data from TMDB; streaming availability is JustWatch data supplied through TMDB.

const BASE = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/w500';

// The family's paid services (from the Subscriptions table). Matched by provider name in the
// "included with subscription" list for the US.
const OUR_SERVICES = [
    { key: 'netflix', label: 'Netflix', match: /^netflix/i },
    { key: 'prime', label: 'Prime Video', match: /^amazon prime video/i },
    { key: 'disney', label: 'Disney+', match: /^disney\s*(plus|\+)/i },
    { key: 'hulu', label: 'Hulu', match: /^hulu/i },
    { key: 'appletv', label: 'Apple TV+', match: /^apple tv/i },
    { key: 'paramount', label: 'Paramount+', match: /^paramount/i },
    { key: 'peacock', label: 'Peacock', match: /^peacock/i },
];

// Stores for renting or buying, in the order we'd rather use them.
const STORES = [
    { label: 'Apple TV', match: /^apple tv/i },
    { label: 'Prime Video', match: /^amazon video|^amazon prime video/i },
    { label: 'YouTube', match: /^youtube/i },
    { label: 'Google Play', match: /^google play/i },
    { label: 'Fandango at Home', match: /^fandango|^vudu/i },
];

async function tmdb(path, params = {}) {
    const key = process.env.TMDB_API_KEY;
    if (!key) throw Object.assign(new Error('TMDB_API_KEY is not set for this environment'), { status: 500 });
    const url = new URL(BASE + path);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, v);
    const headers = { accept: 'application/json' };
    // Accept either the short v3 "API Key" or the long v4 "Read Access Token".
    if (key.length > 60) headers.authorization = `Bearer ${key}`;
    else url.searchParams.set('api_key', key);
    const res = await fetch(url, { headers });
    if (!res.ok) throw Object.assign(new Error(`TMDB ${res.status} on ${path}`), { status: res.status === 401 ? 502 : res.status });
    return res.json();
}

function uniq(arr) { return [...new Set(arr)]; }

// Turn TMDB's watch/providers US block into our three buckets.
function summarizeProviders(us) {
    if (!us) return { included: [], rent: [], buy: [], link: null };
    const flat = [...(us.flatrate || []), ...(us.free || []), ...(us.ads || [])].map(p => p.provider_name);
    const included = OUR_SERVICES.filter(s => flat.some(n => s.match.test(n))).map(s => s.label);
    const storeNames = (list) => uniq((list || []).map(p => {
        const s = STORES.find(st => st.match.test(p.provider_name));
        return s ? s.label : null;
    }).filter(Boolean)).sort((a, b) => STORES.findIndex(s => s.label === a) - STORES.findIndex(s => s.label === b));
    return { included, rent: storeNames(us.rent), buy: storeNames(us.buy), link: us.link || null };
}

// --- Ratings and content heads-up ---
// Official US rating from TMDB's release data. TMDB doesn't carry the MPA's written reason,
// so "contentFlags" come from TMDB's user keywords and are a heads-up, not an official rating reason.
const RATING_ORDER = ['G', 'PG', 'PG-13', 'R', 'NC-17'];
function certificationFrom(releaseDates) {
    const us = ((releaseDates && releaseDates.results) || []).find(r => r.iso_3166_1 === 'US');
    if (!us) return { certification: null, descriptors: [] };
    const rel = us.release_dates || [];
    // Prefer theatrical (3), then limited (2), digital (4), physical (5), TV (6), premiere (1).
    const pref = [3, 2, 4, 5, 6, 1];
    const sorted = [...rel].filter(r => r.certification).sort((a, b) => pref.indexOf(a.type) - pref.indexOf(b.type));
    const hit = sorted[0];
    const descriptors = uniq(rel.flatMap(r => (r.descriptors || []).map(d => typeof d === 'string' ? d : (d && (d.name || d.descriptor)) || '')).filter(Boolean));
    return { certification: hit ? hit.certification.trim() : null, descriptors };
}

const FLAG_RULES = [
    { flag: 'Sex & nudity', match: /\b(sex|sexy|sexual\w*|sex scene|nudity|nude|naked|topless|erotic\w*|softcore|sensual\w*|seduction|stripper|stripping|strip club|striptease|prostitut\w*|escort|brothel|orgy|threesome|pornograph\w*|porn|lingerie|sex worker|bdsm|sadomasochism|spanking|fetish\w*|kink\w*|perversion|voyeur\w*|one night stand|casual sex|swinger\w*)\b/i },
    { flag: 'Sexual violence', match: /\b(rape|sexual assault|sexual abuse|sexual violence|molestation)\b/i },
    { flag: 'Strong violence or gore', match: /\b(gore|gory|graphic violence|torture|brutality|brutal|massacre|splatter|slasher|dismemberment|decapitation|bloody violence|ultraviolence|extreme violence|mutilation|cannibal\w*|serial killer|body horror)\b/i },
    { flag: 'Drug use', match: /\b(drug use|drugs|drug addiction|drug addict|cocaine|heroin|meth|methamphetamine|overdose|drug dealer|drug abuse|drug trafficking|marijuana|lsd|psychedelic\w*)\b/i },
    { flag: 'Strong language', match: /\b(profanity|swearing|foul language|vulgarity)\b/i },
    { flag: 'Suicide or self-harm', match: /\b(suicide|self harm|self-harm)\b/i },
];
function contentFlags(keywords) {
    const names = ((keywords && (keywords.keywords || keywords.results)) || []).map(k => k.name || '');
    return FLAG_RULES.filter(r => names.some(n => r.match.test(n))).map(r => r.flag);
}

// One TMDB call per movie: where it streams, its rating and content heads-up.
async function extrasFor(id) {
    const m = await tmdb(`/movie/${id}`, { append_to_response: 'watch/providers,release_dates,keywords,external_ids' });
    const cert = certificationFrom(m.release_dates);
    const wp = m['watch/providers'] && m['watch/providers'].results && m['watch/providers'].results.US;
    return {
        availability: summarizeProviders(wp),
        certification: cert.certification,
        ratingDescriptors: cert.descriptors,
        contentFlags: contentFlags(m.keywords),
        imdbId: (m.external_ids && m.external_ids.imdb_id) || m.imdb_id || null,
    };
}

async function providersFor(id) {
    const data = await tmdb(`/movie/${id}/watch/providers`);
    return summarizeProviders(data.results && data.results.US);
}

function basic(m) {
    return {
        id: m.id,
        title: m.title,
        year: (m.release_date || '').slice(0, 4) || null,
        poster: m.poster_path ? IMG + m.poster_path : null,
        overview: m.overview || '',
        rating: typeof m.vote_average === 'number' ? Math.round(m.vote_average * 10) / 10 : null,
    };
}

function send(res, status, body, cacheSeconds = 0) {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    if (cacheSeconds) res.setHeader('cache-control', `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds}`);
    else res.setHeader('cache-control', 'no-store');
    res.statusCode = status;
    res.end(JSON.stringify(body));
}

function fail(res, err) {
    console.error(err);
    send(res, err.status && err.status >= 400 ? err.status : 500, { error: err.message || 'Lookup failed' });
}

let providerIdCache = null;
// TMDB provider IDs for our services, resolved by name once per warm function instance.
async function ourProviderIds(onlyKey) {
    if (!providerIdCache) {
        const data = await tmdb('/watch/providers/movie', { watch_region: 'US' });
        providerIdCache = {};
        for (const s of OUR_SERVICES) {
            providerIdCache[s.key] = (data.results || []).filter(p => s.match.test(p.provider_name)).map(p => p.provider_id);
        }
    }
    const keys = onlyKey && providerIdCache[onlyKey] ? [onlyKey] : Object.keys(providerIdCache);
    return uniq(keys.flatMap(k => providerIdCache[k]));
}

module.exports = { tmdb, providersFor, summarizeProviders, basic, send, fail, ourProviderIds, OUR_SERVICES, IMG, extrasFor, certificationFrom, contentFlags, RATING_ORDER };

/* Build Timestamp: 12/28/2026, 11:30:00 AM MST */
