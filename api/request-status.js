/* /api/request-status.js */
// GET /api/request-status -> { count, lastAt, minutesAgo }
// Reads the public join-request counter (meta/accessRequests: a count and a time only, no personal data).
// Used by David's scheduled check to notify him when someone asks to be added to the family list.
const PROJECT = 'htmlthegrandcasitatheater';
const API_KEY = 'AIzaSyC8KGYURpNoSFH5rxduLVvSspN3RzdVIlQ'; // public web key, same as firebase-config.js

module.exports = async (req, res) => {
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    try {
        const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/meta/accessRequests?key=${API_KEY}`;
        const r = await fetch(url);
        if (r.status === 404) { res.statusCode = 200; return res.end(JSON.stringify({ count: 0, lastAt: null, minutesAgo: null })); }
        if (!r.ok) throw new Error(`Firestore ${r.status}`);
        const d = await r.json();
        const f = d.fields || {};
        const count = parseInt((f.count && (f.count.integerValue || f.count.doubleValue)) || '0', 10);
        const lastAt = (f.lastAt && f.lastAt.timestampValue) || null;
        const minutesAgo = lastAt ? Math.round((Date.now() - Date.parse(lastAt)) / 60000) : null;
        res.statusCode = 200;
        res.end(JSON.stringify({ count, lastAt, minutesAgo }));
    } catch (err) {
        console.error(err);
        res.statusCode = 502;
        res.end(JSON.stringify({ error: err.message }));
    }
};

/* Build Timestamp: 12/28/2026, 1:15:00 PM MST */
