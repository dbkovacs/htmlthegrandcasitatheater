/* /admin_survey.js */
import { db, auth } from './firebase-config.js';
import { collection, onSnapshot, doc, deleteDoc, updateDoc, query, where, arrayUnion, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { tallyByDay, bestSingleNight, bestPairs, summary, dayLabel } from './survey-math.js';

// VVV YOU MUST EDIT THIS LIST VVV
const ADMIN_EMAILS = ['dbkovacs@gmail.com'];
// ^^^ YOU MUST EDIT THIS LIST ^^^

const el = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const names = (arr) => arr.length ? arr.map(esc).join(', ') : '<span class="text-gray-500">-</span>';

function render(responses) {
    const s = summary(responses);
    el('totals').textContent = `${s.households} household${s.households === 1 ? '' : 's'} answered (${s.people} people)`;

    const single = bestSingleNight(responses);
    if (single.length) {
        const b = single[0];
        el('best-single').innerHTML = `
            <p class="text-3xl font-cinzel text-white">${esc(b.label)}</p>
            <p class="mt-1">${b.households} of ${s.households} households (${b.people} of ${s.people} people) can come. Favorite of ${b.preferredBy}.</p>
            <p class="mt-1 text-gray-400 text-sm">Can't come: ${names(b.missingNames)}</p>`;
    } else {
        el('best-single').textContent = 'No answers yet.';
    }

    const pairs = bestPairs(responses);
    if (pairs.length) {
        const p = pairs[0];
        el('best-pair').innerHTML = `
            <p class="text-2xl font-cinzel text-white">${esc(p.label)}</p>
            <p class="mt-1">Reaches ${p.households} of ${s.households} households (${p.people} of ${s.people} people) if you show on both nights.</p>
            <p class="mt-1 text-gray-400 text-sm">Still left out: ${names(p.missingNames)}</p>`;
    } else {
        el('best-pair').textContent = 'No answers yet.';
    }

    const max = Math.max(1, s.households);
    el('day-table').innerHTML = tallyByDay(responses).map(t => `
        <tr>
            <td class="font-semibold text-brand-gold whitespace-nowrap">${esc(t.label)}</td>
            <td>
                <div class="flex items-center gap-2"><div class="bar" style="width:${(t.households / max) * 160}px"></div><span>${t.households} / ${t.people}</span></div>
                <div class="text-xs text-gray-400 mt-1">${names(t.availableNames)}</div>
            </td>
            <td>
                <div class="flex items-center gap-2"><div class="bar-pref" style="width:${(t.preferredBy / max) * 160}px"></div><span>${t.preferredBy}</span></div>
                <div class="text-xs text-gray-400 mt-1">${names(t.preferredNames)}</div>
            </td>
            <td class="text-xs text-gray-400">${names(t.missingNames)}</td>
        </tr>`).join('');

    el('pair-list').innerHTML = pairs.slice(0, 5).map((p, i) => `
        <div class="bg-black/30 p-3 rounded-lg border border-yellow-300/10 flex flex-wrap justify-between gap-2">
            <span><span class="text-gray-500 mr-2">${i + 1}.</span><span class="font-semibold">${esc(p.label)}</span></span>
            <span class="text-gray-300">${p.households} households, ${p.people} people, favorite of ${p.preferredBy}</span>
            <span class="w-full text-xs text-gray-400">Left out: ${names(p.missingNames)}</span>
        </div>`).join('') || '<p class="text-gray-400">No answers yet.</p>';

    const sorted = [...responses].sort((a, b) => String(a.name).localeCompare(String(b.name)));
    el('responses').innerHTML = sorted.map(r => `
        <div class="bg-black/30 p-3 rounded-lg border border-yellow-300/10 flex flex-wrap items-center justify-between gap-2">
            <div>
                <p class="font-semibold">${esc(r.name)} <span class="text-gray-400 font-normal">(${esc(r.headcount)})</span></p>
                <p class="text-xs text-gray-400">Available: ${(r.availableDays || []).map(dayLabel).join(', ')} | Favorite: ${esc(dayLabel(r.preferredDay))} | Phone ends ${esc(String(r.id).slice(-4))}${r.updatedAt?.toDate ? ' | ' + r.updatedAt.toDate().toLocaleString() : ''}</p>
            </div>
            <button class="btn-velvet text-xs py-1 px-2 delete-btn" data-id="${esc(r.id)}">Remove</button>
        </div>`).join('') || '<p class="text-gray-400">No answers yet.</p>';
}

const fmtPhone = (p) => String(p).replace(/^(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');

function renderRequests(reqs) {
    el('requests-section').classList.toggle('hidden', reqs.length === 0);
    reqs.sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
    el('requests').innerHTML = reqs.map(r => `
        <div class="bg-black/30 p-3 rounded-lg border border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
            <div>
                <p class="font-semibold">${esc(r.familyName)} <span class="text-gray-400 font-normal">${esc(fmtPhone(r.phone))}</span></p>
                <p class="text-sm text-gray-300">Gigi's car: <span class="text-brand-gold">"${esc(r.carAnswer)}"</span></p>
                <p class="text-xs text-gray-500">${r.createdAt?.toDate ? r.createdAt.toDate().toLocaleString() : ''}</p>
            </div>
            <div class="flex gap-2">
                <button class="btn-velvet primary text-xs py-1 px-2 approve-req" data-id="${esc(r.id)}" data-phone="${esc(r.phone)}">Add to Family List</button>
                <button class="btn-velvet text-xs py-1 px-2 dismiss-req" data-id="${esc(r.id)}">Dismiss</button>
            </div>
        </div>`).join('');
}

function initializePage() {
    onSnapshot(query(collection(db, 'accessRequests'), where('status', '==', 'new')), (snap) => {
        renderRequests(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (err) => console.error('Could not load access requests:', err));

    el('requests').addEventListener('click', async (e) => {
        const approve = e.target.closest('.approve-req');
        const dismiss = e.target.closest('.dismiss-req');
        const btn = approve || dismiss;
        if (!btn) return;
        btn.disabled = true;
        btn.textContent = approve ? 'Adding...' : 'Dismissing...';
        try {
            const reqRef = doc(db, 'accessRequests', btn.dataset.id);
            if (approve) {
                // Add the number to the family list and close the request together.
                const batch = writeBatch(db);
                batch.update(doc(db, 'settings', 'auction'), { approvedNumbers: arrayUnion(btn.dataset.phone) });
                batch.update(reqRef, { status: 'approved', handledAt: serverTimestamp() });
                await batch.commit();
            } else {
                await updateDoc(reqRef, { status: 'dismissed', handledAt: serverTimestamp() });
            }
        } catch (err) {
            console.error(err);
            btn.textContent = 'Failed - try again';
            btn.disabled = false;
        }
    });

    onSnapshot(collection(db, 'nightSurvey'), (snap) => {
        render(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (err) => {
        console.error('Could not load survey answers:', err);
        el('totals').textContent = err.code === 'permission-denied'
            ? 'Permission denied. The nightSurvey database rule has not been published yet.'
            : `Error loading answers (${err.code}).`;
    });

    el('responses').addEventListener('click', async (e) => {
        const btn = e.target.closest('.delete-btn');
        if (!btn) return;
        btn.textContent = 'Removing...';
        btn.disabled = true;
        try { await deleteDoc(doc(db, 'nightSurvey', btn.dataset.id)); }
        catch (err) { console.error(err); btn.textContent = 'Failed'; }
    });
}

onAuthStateChanged(auth, (user) => {
    if (!user || user.isAnonymous) { window.location.href = 'login.html'; return; }
    if (!ADMIN_EMAILS.includes(user.email)) {
        signOut(auth).then(() => { window.location.href = 'login.html?error=auth'; });
        return;
    }
    initializePage();
});

el('logout-button').addEventListener('click', () => signOut(auth));
const ts = el('build-timestamp');
if (ts) ts.textContent = `Build: ${new Date().toLocaleString()}`;

/* Build Timestamp: 12/28/2026, 11:30:00 AM MST */
