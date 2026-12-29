/* /picks.js */
// Movie picks: each person can pick up to 5 movies. Tapping "Suggest This" on a movie nobody has
// suggested yet creates the suggestion; tapping it on one that's already suggested adds your name
// to it (that's the vote). Picks are stored as movieFans/{movieDocId}_{deviceId} with only a first
// name, so the "Suggested by Ann, Carol" line can be public without showing anyone's phone.
// The phone is checked against the family list once per device (members/{deviceId}, admin-only).
import { db, auth } from './firebase-config.js';
import { collection, doc, getDocs, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { openAccessRequest, cleanPhone } from './access-request.js';
import { howWeWatch } from './movie-lookup.js';

export const MAX_PICKS = 5;
const PHONE_KEY = 'casita.familyPhone';
const NAME_KEY = 'casita.firstName';

function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } }
function read(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }

export function me() { return { phone: read(PHONE_KEY, ''), firstName: read(NAME_KEY, '') }; }
export function forgetName() { store(NAME_KEY, ''); }

export async function ensureAuth() {
    await auth.authStateReady?.();   // let a returning visitor's sign-in load first
    if (!auth.currentUser) await signInAnonymously(auth);
    return auth.currentUser.uid;
}

const escAttr = (s) => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Ask for first name (and the family phone, if this device doesn't have it yet).
function askWho({ needPhone, name }) {
    return new Promise((resolve) => {
        const wrap = document.createElement('div');
        wrap.className = 'fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-[90]';
        wrap.innerHTML = `
            <div class="bg-brand-card w-full max-w-sm p-6 rounded-2xl border-2 border-yellow-300/30 text-white space-y-3" role="dialog" aria-modal="true">
                <h2 class="font-cinzel text-2xl text-brand-gold text-center">Who's Picking?</h2>
                <p class="text-sm text-gray-300 text-center">Your first name shows on the movies you pick. We'll remember it on this device.</p>
                <input type="text" id="who-name" maxlength="30" autocomplete="given-name" placeholder="Your first name" value="${escAttr(name)}"
                    class="w-full bg-black/30 border border-yellow-300/20 text-white rounded-lg p-3 focus:ring-2 focus:ring-yellow-300">
                ${needPhone ? `<input type="tel" id="who-phone" inputmode="numeric" placeholder="Your family phone number"
                    class="w-full bg-black/30 border border-yellow-300/20 text-white rounded-lg p-3 focus:ring-2 focus:ring-yellow-300">
                    <p class="text-xs text-gray-400 text-center">The number on the family list. It stays private.</p>` : ''}
                <p id="who-error" class="text-red-400 text-sm text-center min-h-[1.25rem]"></p>
                <div class="flex gap-3">
                    <button type="button" id="who-cancel" class="btn-velvet flex-1">Cancel</button>
                    <button type="button" id="who-ok" class="btn-velvet primary flex-1">Pick It</button>
                </div>
            </div>`;
        document.body.appendChild(wrap);
        const nameIn = wrap.querySelector('#who-name');
        const phoneIn = wrap.querySelector('#who-phone');
        nameIn.focus();
        const done = (v) => { wrap.remove(); resolve(v); };
        wrap.querySelector('#who-cancel').addEventListener('click', () => done(null));
        wrap.addEventListener('click', (e) => { if (e.target === wrap) done(null); });
        const ok = () => {
            const firstName = nameIn.value.trim().replace(/\s+/g, ' ');
            const err = wrap.querySelector('#who-error');
            if (!firstName) { err.textContent = 'Please enter your first name.'; nameIn.focus(); return; }
            let phone = null;
            if (phoneIn) {
                phone = cleanPhone(phoneIn.value);
                if (phone.length !== 10) { err.textContent = 'Please enter a 10-digit phone number.'; phoneIn.focus(); return; }
            }
            done({ firstName, phone });
        };
        wrap.querySelector('#who-ok').addEventListener('click', ok);
        wrap.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
    });
}

// All picks, grouped by movie document id: { [movieDocId]: [{ uid, firstName }] }
export async function loadFans() {
    const byMovie = {};
    try {
        const snap = await getDocs(collection(db, 'movieFans'));
        snap.forEach(d => { const f = d.data(); (byMovie[f.movieId] = byMovie[f.movieId] || []).push({ uid: f.uid, firstName: f.firstName }); });
    } catch (err) { console.error('Could not load picks:', err); }
    return byMovie;
}

export function namesFor(fans) {
    const names = [...new Set((fans || []).map(f => f.firstName).filter(Boolean))];
    if (names.length <= 3) return names.join(', ');
    return `${names.slice(0, 3).join(', ')} +${names.length - 3} more`;
}

// Movie document ids this device has picked (only ones still waiting to be scheduled count).
export function myPicks(fansByMovie, uid, pendingIds) {
    return Object.keys(fansByMovie).filter(id => pendingIds.has(id) && fansByMovie[id].some(f => f.uid === uid));
}

// Pick a movie. `movie` is TMDB details (from movieDetails); `pendingDocId` is the existing
// suggestion for this movie, if there is one. Returns { ok, docId } or { ok:false, reason }.
export async function pick({ movie, pendingDocId, pickedCount }) {
    if (pickedCount >= MAX_PICKS) return { ok: false, reason: 'limit' };
    let who = me();
    if (!who.firstName || !who.phone) {
        const answer = await askWho({ needPhone: !who.phone, name: who.firstName });
        if (!answer) return { ok: false, reason: 'cancelled' };
        who = { firstName: answer.firstName, phone: answer.phone || who.phone };
    }
    if (!pendingDocId && howWeWatch(movie.availability) === 'unavailable') return { ok: false, reason: 'unavailable' };

    const uid = await ensureAuth();
    const batch = writeBatch(db);
    // Proves this device belongs to someone on the family list (checked by the database rules).
    batch.set(doc(db, 'members', uid), { phone: who.phone, firstName: who.firstName, updatedAt: serverTimestamp() });
    let docId = pendingDocId;
    if (!docId) {
        const ref = doc(collection(db, 'movies'));
        docId = ref.id;
        batch.set(ref, {
            movieTitle: movie.title,
            hostName: who.firstName,
            status: 'pending',
            submittedAt: serverTimestamp(),
            ownerUid: uid,
            tmdbId: movie.id,
            movieYear: movie.year || null,
            posterURL: movie.poster || null,
            trailerLink: movie.trailerLink || null,
            movieTagline: movie.tagline || '',
            certification: movie.certification || null,
            contentFlags: movie.contentFlags || [],
            imdbId: movie.imdbId || null,
            runtime: movie.runtime || null,
            howWeWatch: howWeWatch(movie.availability),
            includedOn: (movie.availability && movie.availability.included) || [],
        });
    }
    batch.set(doc(db, 'movieFans', `${docId}_${uid}`), { movieId: docId, uid, firstName: who.firstName, createdAt: serverTimestamp() });
    try {
        await batch.commit();
        store(PHONE_KEY, who.phone);
        store(NAME_KEY, who.firstName);
        return { ok: true, docId, created: !pendingDocId };
    } catch (err) {
        console.error('Pick failed:', err);
        if (err.code === 'permission-denied') {
            store(PHONE_KEY, '');   // forget a number that isn't on the family list
            openAccessRequest({ phone: who.phone, familyName: '', onTryAgain: () => {} });
            return { ok: false, reason: 'not-listed' };
        }
        return { ok: false, reason: 'error' };
    }
}

// Remove this device's pick. If it was this device's own suggestion and nobody else picked it,
// the suggestion itself goes away too.
export async function unpick({ docId, ownerUid, fans }) {
    const uid = await ensureAuth();
    const batch = writeBatch(db);
    batch.delete(doc(db, 'movieFans', `${docId}_${uid}`));
    const others = (fans || []).filter(f => f.uid !== uid);
    if (ownerUid === uid && !others.length) batch.delete(doc(db, 'movies', docId));
    try { await batch.commit(); return true; } catch (err) { console.error('Remove failed:', err); return false; }
}

/* Build Timestamp: 12/28/2026, 1:55:00 PM MST */
