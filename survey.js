/* /survey.js */
import { db, auth } from './firebase-config.js';
import { doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { DAYS, dayLabel } from './survey-math.js';
import { openAccessRequest, cleanPhone } from './access-request.js';

const form = document.getElementById('survey-form');
const phoneInput = document.getElementById('family-phone');
const nameInput = document.getElementById('household-name');
const headcountInput = document.getElementById('headcount');
const availableBox = document.getElementById('available-days');
const preferredBox = document.getElementById('preferred-days');
const submitButton = document.getElementById('submit-button');
const formError = document.getElementById('form-error');
const successBox = document.getElementById('success-box');
const successDetail = document.getElementById('success-detail');

const selected = new Set();
let preferred = null;

function shortLabel(label) { return label.slice(0, 3); }

function render() {
    availableBox.innerHTML = '';
    preferredBox.innerHTML = '';
    DAYS.forEach(({ code, label }) => {
        const a = document.createElement('button');
        a.type = 'button';
        a.className = `day-btn border-2 border-yellow-300/30 rounded-lg py-3 text-sm ${selected.has(code) ? 'selected' : 'bg-black/30'}`;
        a.textContent = shortLabel(label);
        a.title = label;
        a.setAttribute('aria-pressed', selected.has(code));
        a.addEventListener('click', () => {
            if (selected.has(code)) {
                selected.delete(code);
                if (preferred === code) preferred = null;
            } else {
                selected.add(code);
            }
            // With only one night picked, it's automatically the favorite.
            if (selected.size === 1) preferred = [...selected][0];
            render();
        });
        availableBox.appendChild(a);

        const p = document.createElement('button');
        p.type = 'button';
        p.className = `pref-btn border-2 border-yellow-300/20 rounded-lg py-3 text-sm ${preferred === code ? 'selected' : 'bg-black/30'}`;
        p.textContent = shortLabel(label);
        p.title = label;
        p.disabled = !selected.has(code);
        p.setAttribute('aria-pressed', preferred === code);
        p.addEventListener('click', () => { preferred = code; render(); });
        preferredBox.appendChild(p);
    });
}


form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.textContent = '';

    const phone = cleanPhone(phoneInput.value);
    const name = nameInput.value.trim();
    const headcount = parseInt(headcountInput.value, 10);

    if (phone.length !== 10) { formError.textContent = 'Please enter a 10-digit phone number.'; return; }
    if (!name) { formError.textContent = 'Please enter your household name.'; return; }
    if (!headcount || headcount < 1 || headcount > 20) { formError.textContent = 'How many people is a number from 1 to 20.'; return; }
    if (selected.size === 0) { formError.textContent = 'Pick at least one night you could come.'; return; }
    if (!preferred || !selected.has(preferred)) { formError.textContent = 'Pick your favorite night in Step 2.'; return; }

    submitButton.disabled = true;
    submitButton.textContent = 'Sending...';

    try {
        await auth.authStateReady?.();
        if (!auth.currentUser) await signInAnonymously(auth);
        const availableDays = DAYS.map(d => d.code).filter(c => selected.has(c));
        // Document ID is the family phone. The database rules check it against the family list,
        // so the list itself never has to be sent to anyone's browser.
        await setDoc(doc(db, 'nightSurvey', phone), {
            name,
            headcount,
            availableDays,
            preferredDay: preferred,
            updatedAt: serverTimestamp(),
        });
        form.classList.add('hidden');
        successDetail.textContent = `We have ${name} (${headcount}) down for ${availableDays.map(dayLabel).join(', ')}, with ${dayLabel(preferred)} as your favorite.`;
        successBox.classList.remove('hidden');
        // Remember this household on this device so voting on the browse page doesn't ask again.
        try {
            localStorage.setItem('casita.familyPhone', JSON.stringify(phone));
            localStorage.setItem('casita.householdName', JSON.stringify(name));
        } catch { /* storage unavailable */ }
        let left = 5;
        const note = document.getElementById('redirect-note');
        const tick = () => {
            if (left <= 0) { window.location.href = 'browse.html?from=survey'; return; }
            note.textContent = `Taking you there in ${left}...`;
            left--;
            setTimeout(tick, 1000);
        };
        tick();
    } catch (err) {
        console.error('Survey save failed:', err);
        if (err.code === 'permission-denied') {
            formError.textContent = "That number isn't on the family list.";
            openAccessRequest({ phone, familyName: name, onTryAgain: () => { phoneInput.focus(); phoneInput.select(); } });
        } else {
            formError.textContent = 'Something went wrong. Please try again.';
        }
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Send My Answer';
    }
});

onAuthStateChanged(auth, (user) => {
    if (!user) signInAnonymously(auth).catch(err => console.error('Anonymous sign-in failed:', err));
});

document.addEventListener('DOMContentLoaded', () => {
    render();
    const ts = document.getElementById('build-timestamp');
    if (ts) ts.textContent = `Build: ${new Date().toLocaleString()}`;
});
render();

/* Build Timestamp: 12/28/2026, 11:30:00 AM MST */
