/* /access-request.js */
// Shared "number not on the family list" pop-up: try a different number, or request to be added.
// Used by every page that checks phone numbers against the family list (survey, Santa signup).
// Requests land in the accessRequests collection; David approves them on admin_survey.html.
import { db, auth } from './firebase-config.js';
import { collection, doc, writeBatch, increment, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

export function cleanPhone(v) {
    let d = String(v || '').replace(/\D/g, '');
    if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
    return d;
}

const INPUT = 'w-full bg-black/30 border border-yellow-300/20 text-white rounded-lg p-3 focus:ring-2 focus:ring-yellow-300 focus:border-yellow-300 transition';
const LABEL = 'block text-sm font-medium text-gray-300 mb-2 font-cinzel tracking-wider';

let overlay = null;

function build() {
    overlay = document.createElement('div');
    overlay.id = 'access-request-overlay';
    overlay.className = 'fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-[100] hidden';
    overlay.innerHTML = `
        <div class="bg-brand-card w-full max-w-md max-h-[95vh] overflow-y-auto p-6 md:p-8 rounded-2xl border-2 border-yellow-300/30 shadow-2xl shadow-black/60 text-white" role="dialog" aria-modal="true" aria-labelledby="ar-title">
            <div id="ar-form-view" class="space-y-5">
                <div class="text-center">
                    <h2 id="ar-title" class="font-cinzel text-2xl text-brand-gold">We couldn't find that number</h2>
                    <p class="text-gray-300 mt-2 text-sm">It isn't on the family list yet. Double-check it and try again, or ask to be added.</p>
                </div>
                <button type="button" id="ar-try-again" class="btn-velvet w-full">Try a Different Number</button>
                <div class="border-t border-yellow-300/10 pt-5 space-y-4">
                    <p class="font-cinzel text-lg text-brand-gold text-center">Request to Be Added</p>
                    <div><label for="ar-phone" class="${LABEL}">Phone Number</label>
                        <input type="tel" id="ar-phone" inputmode="numeric" class="${INPUT}"></div>
                    <div><label for="ar-family" class="${LABEL}">Family Name</label>
                        <input type="text" id="ar-family" maxlength="60" placeholder="e.g., The Smiths" class="${INPUT}"></div>
                    <div><label for="ar-car" class="${LABEL}">What kind of car does Gigi drive?</label>
                        <input type="text" id="ar-car" maxlength="100" autocomplete="off" class="${INPUT}">
                        <p class="text-xs text-gray-400 mt-1">Just so we know it's really family.</p></div>
                    <p id="ar-error" class="text-red-400 text-center text-sm min-h-[1.25rem]"></p>
                    <button type="button" id="ar-send" class="btn-velvet primary w-full">Send Request</button>
                </div>
            </div>
            <div id="ar-sent-view" class="hidden text-center space-y-4">
                <h2 class="font-cinzel text-3xl text-brand-gold">Request Sent!</h2>
                <p class="text-gray-300">David will add your number to the family list. Once he does, come back and try again.</p>
                <button type="button" id="ar-close" class="btn-velvet w-full">OK</button>
            </div>
        </div>`;
    document.body.appendChild(overlay);

    const $ = (id) => overlay.querySelector('#' + id);
    const close = () => overlay.classList.add('hidden');

    $('ar-close').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !overlay.classList.contains('hidden')) close(); });
    $('ar-try-again').addEventListener('click', () => {
        close();
        if (typeof overlay._onTryAgain === 'function') overlay._onTryAgain();
    });

    $('ar-send').addEventListener('click', async () => {
        const err = $('ar-error');
        err.textContent = '';
        const phone = cleanPhone($('ar-phone').value);
        const familyName = $('ar-family').value.trim();
        const carAnswer = $('ar-car').value.trim();
        if (phone.length !== 10) { err.textContent = 'Please enter a 10-digit phone number.'; return; }
        if (!familyName) { err.textContent = 'Please enter your family name.'; return; }
        if (!carAnswer) { err.textContent = "Please answer the question about Gigi's car."; return; }

        const btn = $('ar-send');
        btn.disabled = true;
        btn.textContent = 'Sending...';
        try {
            await auth.authStateReady?.();
            if (!auth.currentUser) await signInAnonymously(auth);
            // Save the request and bump the public counter together. The counter holds only a count and a
            // time (no names or numbers); a scheduled check uses it to tell David a new request came in.
            const batch = writeBatch(db);
            batch.set(doc(collection(db, 'accessRequests')), {
                phone, familyName, carAnswer, status: 'new', createdAt: serverTimestamp(),
            });
            batch.set(doc(db, 'meta', 'accessRequests'), { count: increment(1), lastAt: serverTimestamp() }, { merge: true });
            await batch.commit();
            $('ar-form-view').classList.add('hidden');
            $('ar-sent-view').classList.remove('hidden');
        } catch (e) {
            console.error('Access request failed:', e);
            err.textContent = 'Something went wrong sending your request. Please try again.';
        } finally {
            btn.disabled = false;
            btn.textContent = 'Send Request';
        }
    });
}

// Open the pop-up. phone/familyName prefill the request; onTryAgain runs after "Try a Different Number".
export function openAccessRequest({ phone = '', familyName = '', onTryAgain = null } = {}) {
    if (!overlay) build();
    const $ = (id) => overlay.querySelector('#' + id);
    $('ar-form-view').classList.remove('hidden');
    $('ar-sent-view').classList.add('hidden');
    $('ar-error').textContent = '';
    $('ar-phone').value = cleanPhone(phone);
    if (familyName && !$('ar-family').value) $('ar-family').value = familyName;
    overlay._onTryAgain = onTryAgain;
    overlay.classList.remove('hidden');
    $('ar-try-again').focus();
}

/* Build Timestamp: 12/28/2026, 12:30:00 PM MST */
