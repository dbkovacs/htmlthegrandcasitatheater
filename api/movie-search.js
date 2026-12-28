/* /api/movie-search.js */
// GET /api/movie-search?q=jaws  -> up to 8 matches, each with where it streams for us.
const { tmdb, extrasFor, basic, send, fail } = require('./_tmdb');

module.exports = async (req, res) => {
    try {
        const q = String((req.query && req.query.q) || '').trim().slice(0, 100);
        if (q.length < 2) return send(res, 400, { error: 'Type at least 2 letters' });
        const data = await tmdb('/search/movie', { query: q, include_adult: 'false', language: 'en-US', region: 'US' });
        const top = (data.results || []).slice(0, 14).map(basic);
        const withProviders = await Promise.all(top.map(async m => {
            try { return { ...m, ...(await extrasFor(m.id)) }; }
            catch { return { ...m, availability: null }; }
        }));
        // Only movies we can actually watch: included with a service, or rentable/buyable.
        const watchable = withProviders.filter(m => {
            const a = m.availability;
            return a && ((a.included && a.included.length) || (a.rent && a.rent.length) || (a.buy && a.buy.length));
        }).slice(0, 8);
        send(res, 200, { results: watchable, hidden: withProviders.length - watchable.length, attribution: 'Streaming data from JustWatch via TMDB' }, 3600);
    } catch (err) { fail(res, err); }
};

/* Build Timestamp: 12/28/2026, 11:30:00 AM MST */
