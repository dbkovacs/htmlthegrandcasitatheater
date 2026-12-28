/* /api/movie-details.js */
// GET /api/movie-details?id=578  -> poster, trailer, runtime, US rating, and where it streams for us.
const { tmdb, summarizeProviders, basic, send, fail, certificationFrom, contentFlags } = require('./_tmdb');

module.exports = async (req, res) => {
    try {
        const id = parseInt(req.query && req.query.id, 10);
        if (!id) return send(res, 400, { error: 'Missing movie id' });
        const m = await tmdb(`/movie/${id}`, { language: 'en-US', append_to_response: 'videos,release_dates,watch/providers,keywords,external_ids' });

        const vids = (m.videos && m.videos.results) || [];
        const yt = vids.filter(v => v.site === 'YouTube');
        const trailer = yt.find(v => v.type === 'Trailer' && v.official) || yt.find(v => v.type === 'Trailer') || yt.find(v => v.type === 'Teaser');

        const cert = certificationFrom(m.release_dates);

        const providers = m['watch/providers'] && m['watch/providers'].results && m['watch/providers'].results.US;

        send(res, 200, {
            ...basic(m),
            runtime: m.runtime || null,
            tagline: m.tagline || '',
            certification: cert.certification,
            ratingDescriptors: cert.descriptors,
            contentFlags: contentFlags(m.keywords),
            keywords: ((m.keywords && m.keywords.keywords) || []).map(k => k.name),
            imdbId: (m.external_ids && m.external_ids.imdb_id) || m.imdb_id || null,
            trailerLink: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
            availability: summarizeProviders(providers),
            attribution: 'Streaming data from JustWatch via TMDB',
        }, 3600);
    } catch (err) { fail(res, err); }
};

/* Build Timestamp: 12/28/2026, 11:30:00 AM MST */
