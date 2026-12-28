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

// Keys match content-icons.js. Built from TMDB's community tags (and the Horror genre), so they
// are a heads-up, not the MPA's official reason.
const FLAG_RULES = [
    { flag: 'violence', match: /\b(violence|violent|gun violence|gunfight|shootout|murder|killing|killer|massacre|brutality|brutal|torture|assassin\w*|hitman|fistfight|gang violence|war violence|bloodbath|execution|mass shooting|beating|serial killer|slaughter)\b/i },
    { flag: 'peril', match: /\b(peril|danger|dangerous|disaster|natural disaster|survival|kidnapping|hostage|shark attack|animal attack|monster|creature|car crash|plane crash|shipwreck|terrorism|terrorist|bomb|explosion)\b/i },
    { flag: 'language', match: /\b(profanity|swearing|foul language|vulgarity|cursing|obscenity|strong language)\b/i },
    { flag: 'nudity', match: /\b(nudity|nude|naked|topless|female nudity|male nudity|skinny dipping|full frontal)\b/i },
    { flag: 'sexual', match: /\b(sex|sexy|sexual\w*|sex scene|erotic\w*|softcore|sensual\w*|seduction|stripper|stripping|strip club|striptease|prostitut\w*|escort|brothel|orgy|threesome|pornograph\w*|porn|lingerie|sex worker|bdsm|sadomasochism|spanking|fetish\w*|kink\w*|perversion|voyeur\w*|one night stand|casual sex|swinger\w*|affair|adultery|infidelity)\b/i },
    { flag: 'alcohol', match: /\b(alcohol|alcoholism|alcoholic|drunk|drunkenness|binge drinking|hangover|drinking|bootlegger|bootlegging|prohibition era)\b/i },
    { flag: 'substance', match: /\b(drug use|drugs|drug addiction|drug addict|cocaine|heroin|meth|methamphetamine|overdose|drug dealer|drug abuse|drug trafficking|drug cartel|marijuana|lsd|psychedelic\w*|opioid\w*)\b/i },
    { flag: 'gore', match: /\b(gore|gory|blood|bloody|splatter|dismemberment|decapitation|mutilation|body horror|cannibal\w*|graphic violence|ultraviolence|extreme violence)\b/i },
    { flag: 'horror', match: /\b(horror|supernatural horror|haunting|haunted house|haunted|demon\w*|demonic possession|possession|exorcism|ghost|zombie\w*|slasher|jump scare|evil spirit|occult|witchcraft|vampire)\b/i },
    { flag: 'smoking', match: /\b(smoking|cigarette\w*|cigar\w*|tobacco|vaping|smoker)\b/i },
    { flag: 'crude', match: /\b(crude humor|gross-out|gross out|toilet humor|fart\w*|vulgar humor|raunchy|sex comedy|teen sex comedy|stoner comedy)\b/i },
    { flag: 'mature', match: /\b(suicide|self harm|self-harm|depression|domestic abuse|domestic violence|child abuse|sexual abuse|rape|sexual assault|sexual violence|molestation|trauma|ptsd|racism|incest|abortion|terminal illness|death of a child)\b/i },
];
function contentFlags(keywords, genres) {
    const names = ((keywords && (keywords.keywords || keywords.results)) || []).map(k => k.name || '');
    const flags = FLAG_RULES.filter(r => names.some(n => r.match.test(n))).map(r => r.flag);
    if ((genres || []).some(g => g.id === 27) && !flags.includes('horror')) flags.push('horror');   // Horror genre
    return flags;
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
        contentFlags: contentFlags(m.keywords, m.genres),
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
