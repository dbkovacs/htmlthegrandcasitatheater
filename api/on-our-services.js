/* /api/on-our-services.js */
// GET /api/on-our-services?page=1&genre=35&service=netflix
// Popular movies included with at least one of our subscriptions (US).
const { tmdb, providersFor, basic, send, fail, ourProviderIds } = require('./_tmdb');

module.exports = async (req, res) => {
    try {
        const qs = req.query || {};
        const page = Math.min(Math.max(parseInt(qs.page, 10) || 1, 1), 20);
        const genre = /^\d+$/.test(qs.genre || '') ? qs.genre : '';
        const service = /^[a-z]+$/.test(qs.service || '') ? qs.service : '';
        const ids = await ourProviderIds(service);
        if (!ids.length) return send(res, 200, { page, totalPages: 0, results: [] }, 3600);

        const data = await tmdb('/discover/movie', {
            watch_region: 'US',
            with_watch_providers: ids.join('|'),
            with_watch_monetization_types: 'flatrate|free|ads',
            with_genres: genre,
            sort_by: 'popularity.desc',
            'vote_count.gte': '150',
            include_adult: 'false',
            language: 'en-US',
            page: String(page),
        });
        const results = await Promise.all((data.results || []).map(basic).map(async m => {
            try { return { ...m, availability: await providersFor(m.id) }; }
            catch { return { ...m, availability: null }; }
        }));
        send(res, 200, {
            page,
            totalPages: Math.min(data.total_pages || 0, 20),
            results,
            attribution: 'Streaming data from JustWatch via TMDB',
        }, 21600);
    } catch (err) { fail(res, err); }
};

/* Build Timestamp: 12/28/2026, 11:30:00 AM MST */
