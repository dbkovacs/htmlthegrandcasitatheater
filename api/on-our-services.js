/* /api/on-our-services.js */
// GET /api/on-our-services?page=1&genre=35&service=netflix
// Popular movies included with at least one of our subscriptions (US).
const { tmdb, extrasFor, basic, send, fail, ourProviderIds, OUR_SERVICES } = require('./_tmdb');

module.exports = async (req, res) => {
    try {
        const qs = req.query || {};
        const page = Math.min(Math.max(parseInt(qs.page, 10) || 1, 1), 60);
        const genre = /^\d+$/.test(qs.genre || '') ? qs.genre : '';
        const service = /^[a-z]+$/.test(qs.service || '') ? qs.service : '';
        const year = /^(19|20)\d{2}$/.test(qs.year || '') ? qs.year : '';
        // "newest" = Release Date button: released this year or the two before, newest first.
        const newest = qs.sort === 'newest';
        const family = qs.family === '1';   // Family-friendly: US rating PG-13 or lower
        const today = new Date().toISOString().slice(0, 10);
        const threeYearsStart = `${new Date().getFullYear() - 2}-01-01`;
        const ids = await ourProviderIds(service);
        if (!ids.length) return send(res, 200, { page, totalPages: 0, results: [] }, 3600);

        const data = await tmdb('/discover/movie', {
            watch_region: 'US',
            with_watch_providers: ids.join('|'),
            with_watch_monetization_types: 'flatrate|free|ads',
            with_genres: genre,
            certification_country: family ? 'US' : '',
            'certification.lte': family ? 'PG-13' : '',
            primary_release_year: year,
            sort_by: newest ? 'primary_release_date.desc' : 'popularity.desc',
            'primary_release_date.lte': newest ? today : '',
            'primary_release_date.gte': newest && !year ? threeYearsStart : '',
            // Release Date (no year picked) needs real audience interest, or brand-new obscure titles crowd out
            // everything; a single picked year can go lower since it's sorted by popularity.
            'vote_count.gte': newest && !year ? '100' : (newest || year ? '25' : '150'),
            include_adult: 'false',
            language: 'en-US',
            page: String(page),
        });
        const checked = await Promise.all((data.results || []).map(basic).map(async m => {
            try { return { ...m, ...(await extrasFor(m.id)) }; }
            catch { return { ...m, availability: null }; }
        }));
        // TMDB's discover filter is loose: a movie that is merely rentable on one of these providers
        // (e.g. the Apple TV store) and streaming somewhere else (e.g. HBO Max) can slip through.
        // Keep only movies actually included with our subscriptions (and with the chosen service).
        const wanted = service ? (OUR_SERVICES.find(s => s.key === service) || {}).label : null;
        const results = checked.filter(m => {
            const inc = (m.availability && m.availability.included) || [];
            if (family && ['R', 'NC-17'].includes(m.certification)) return false;
            return wanted ? inc.includes(wanted) : inc.length > 0;
        });
        send(res, 200, {
            page,
            totalPages: Math.min(data.total_pages || 0, 60),
            results,
            attribution: 'Streaming data from JustWatch via TMDB',
        }, 21600);
    } catch (err) { fail(res, err); }
};

/* Build Timestamp: 12/28/2026, 11:30:00 AM MST */
