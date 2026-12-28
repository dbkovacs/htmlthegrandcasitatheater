/* /movie-votes.js */
// One vote per household per suggested movie, checked against the family phone list by the
// database rules (movieVotes/{movieId}_{phone}). Only the admin can read votes, so who voted
// for what stays private; this device remembers its own votes so the button shows "Voted".
import { db, auth } from './firebase-config.js';
import { doc, setDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { openAccessRequest, cleanPhone } from './access-request.js';

const PHONE_KEY = 'casita.familyPhone';
const VOTES_KEY = 'casita.myVotes';

function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } }
function read(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } }

export const savedPhone = () => read(PHONE_KEY, '');
export const myVotes = () => new Set(read(VOTES_KEY, []));
function remember(movieId, on) {
    const v = myVotes();
    if (on) v.add(movieId); else v.delete(movieId);
    store(VOTES_KEY, [...v]);
}

async function ensureAuth() { if (!auth.currentUser) await signInAnonymously(auth); }

// Ask for the family phone once (remembered on this device afterwards).
function askPhone() {
    return new Promise((resolve) => {
        const wrap = document.createElement('div');
        wrap.className = 'fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-[90]';
        wrap.innerHTML = `
            <div class="bg-brand-card w-full max-w-sm p-6 rounded-2xl border-2 border-yellow-300/30 text-white space-y-4" role="dialog" aria-modal="true">
                <h2 class="font-cinzel text-2xl text-brand-gold text-center">Cast Your Vote</h2>
                <p class="text-sm text-gray-300 text-center">Enter your family phone number. One vote per household per movie. We'll remember it on this device.</p>
                <input type="tel" id="vote-phone" inputmode="numeric" placeholder="The number on the family list"
                    class="w-full bg-black/30 border border-yellow-300/20 text-white rounded-lg p-3 focus:ring-2 focus:ring-yellow-300">
                <p id="vote-phone-error" class="text-red-400 text-sm text-center min-h-[1.25rem]"></p>
                <div class="flex gap-3">
                    <button type="button" id="vote-cancel" class="btn-velvet flex-1">Cancel</button>
                    <button type="button" id="vote-ok" class="btn-velvet primary flex-1">Vote</button>
                </div>
            </div>`;
        document.body.appendChild(wrap);
        const input = wrap.querySelector('#vote-phone');
        input.focus();
        const done = (v) => { wrap.remove(); resolve(v); };
        wrap.querySelector('#vote-cancel').addEventListener('click', () => done(null));
        wrap.addEventListener('click', (e) => { if (e.target === wrap) done(null); });
        const ok = () => {
            const p = cleanPhone(input.value);
            if (p.length !== 10) { wrap.querySelector('#vote-phone-error').textContent = 'Please enter a 10-digit phone number.'; return; }
            done(p);
        };
        wrap.querySelector('#vote-ok').addEventListener('click', ok);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
    });
}

// Toggle this household's vote for a suggested movie.
// Returns true (voted), false (vote removed), null (cancelled or number not on the list) or 'error'.
export async function toggleVote(movieId) {
    const voted = myVotes().has(movieId);
    let phone = savedPhone();
    if (!phone) {
        phone = await askPhone();
        if (!phone) return null;
    }
    const ref = doc(db, 'movieVotes', `${movieId}_${phone}`);
    try {
        await ensureAuth();
        if (voted) {
            await deleteDoc(ref);
            remember(movieId, false);
            return false;
        }
        await setDoc(ref, { movieId, phone, createdAt: serverTimestamp() });
        store(PHONE_KEY, phone);
        remember(movieId, true);
        return true;
    } catch (err) {
        console.error('Vote failed:', err);
        if (err.code === 'permission-denied') {
            store(PHONE_KEY, '');   // forget a number that isn't on the list
            openAccessRequest({ phone, onTryAgain: () => toggleVote(movieId) });
            return null;
        }
        return 'error';
    }
}

/* Build Timestamp: 12/28/2026, 1:00:00 PM MST */
