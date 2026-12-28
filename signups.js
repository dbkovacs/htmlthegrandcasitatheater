/*
    Folder: /
    File: signups.js
    Extension: .js
*/

import { db, auth } from './firebase-config.js';
import { collection, addDoc, serverTimestamp, query, where, getDocs, doc, deleteDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { searchMovies, movieDetails, availabilityTags, howWeWatch, posterImg, esc, ratingBadge, ratingMeaning, contentNotes, historyRibbon, isAdultRating } from './movie-lookup.js';
import { loadHistory, historyFor, fmtDate } from './movie-history.js';
let history = [];
loadHistory().then(h => { history = h; });

// --- Movie Finder (TMDB) ---
const searchInput = document.getElementById('movie-search');
const searchResults = document.getElementById('search-results');
const selectedBox = document.getElementById('selected-movie');
const movieTitleInput = document.getElementById('movie');
let pickedMovie = null;   // details of the movie chosen from search
let searchTimer = null;
let searchSeq = 0;
let lastResults = [];

function clearPick() {
    pickedMovie = null;
    selectedBox.classList.add('hidden');
    selectedBox.innerHTML = '';
}

function renderResults(results) {
    lastResults = results;
    if (!results.length) { searchResults.innerHTML = '<p class="text-sm text-gray-400">No streamable matches. Movies that can\'t be streamed, rented or bought right now are hidden.</p>'; return; }
    searchResults.innerHTML = results.map(m => `
        <button type="button" data-id="${m.id}" class="pick-btn w-full text-left flex gap-3 items-start bg-black/30 hover:bg-black/50 border border-yellow-300/10 hover:border-yellow-300/40 rounded-lg p-2 transition">
            <div class="relative flex-shrink-0">${posterImg(m.poster, m.title)}${historyRibbon(historyFor(m, history), () => '')}</div>
            <div class="min-w-0">
                <p class="font-semibold text-brand-gold">${esc(m.title)} <span class="text-gray-400 font-normal">${m.year ? '(' + esc(m.year) + ')' : ''}</span> ${ratingBadge(m.certification)}</p>
                ${availabilityTags(m.availability)}
                ${contentNotes(m)}
            </div>
        </button>`).join('');
}

async function pickMovie(id) {
    searchResults.innerHTML = '';
    selectedBox.classList.remove('hidden');
    selectedBox.innerHTML = '<p class="text-sm text-gray-400">Loading movie details...</p>';
    try {
        const d = await movieDetails(id);
        if (howWeWatch(d.availability) === 'unavailable') {
            pickedMovie = null;
            movieTitleInput.value = '';
            selectedBox.innerHTML = `<p class="text-sm text-red-300">"${esc(d.title)}" isn't available to stream, rent or buy right now, so it can't be suggested. Please pick another movie.</p>`;
            return;
        }
        pickedMovie = d;
        movieTitleInput.value = d.title;
        searchInput.value = '';
        selectedBox.innerHTML = `
            <div class="flex gap-4 items-start bg-black/40 border border-yellow-300/40 rounded-lg p-3">
                <div class="relative flex-shrink-0">${posterImg(d.poster, d.title, 'w-20 h-[120px]')}${historyRibbon(historyFor(d, history), () => '')}</div>
                <div class="min-w-0 flex-1">
                    <p class="font-cinzel text-lg text-brand-gold">${esc(d.title)} ${d.year ? '<span class="text-gray-400 text-sm">(' + esc(d.year) + ')</span>' : ''}</p>
                    <p class="text-xs text-gray-400 flex items-center gap-1.5">${ratingBadge(d.certification)}<span>${[d.runtime ? d.runtime + ' min' : null].filter(Boolean).map(esc).join(' | ')}</span></p>
                    <p class="text-xs text-gray-300 mt-1">${esc(ratingMeaning(d.certification))}</p>
                    ${availabilityTags(d.availability)}
                    ${contentNotes(d, { long: true })}
                    ${(() => {
                        const h = historyFor(d, history);
                        if (h && h.status === 'watched') return `<p class="text-sm font-semibold text-red-300 mt-2">We already watched this on ${esc(fmtDate(h.date))}.</p>`;
                        if (h && h.status === 'scheduled') return `<p class="text-sm font-semibold text-green-300 mt-2">Already scheduled for ${esc(fmtDate(h.date))}.</p>`;
                        if (h && h.status === 'suggested') return `<p class="text-sm font-semibold text-amber-300 mt-2">Someone already suggested this one.</p>`;
                        return '';
                    })()}
                    ${isAdultRating(d.certification) ? '<p class="text-sm text-red-300 mt-2">Heads up: this is an adults-only pick. Please make sure it suits everyone coming.</p>' : ''}
                    <button type="button" id="clear-pick" class="text-xs text-gray-400 underline mt-2 hover:text-yellow-300">Not this one</button>
                </div>
            </div>`;
        document.getElementById('clear-pick').addEventListener('click', () => { clearPick(); movieTitleInput.value = ''; searchInput.focus(); });
    } catch (err) {
        console.error(err);
        selectedBox.innerHTML = '<p class="text-sm text-red-400">Could not load that movie. You can still type the title below.</p>';
        pickedMovie = null;
    }
}

if (searchInput) {
    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimer);
        const q = searchInput.value.trim();
        if (q.length < 2) { searchResults.innerHTML = ''; return; }
        searchTimer = setTimeout(async () => {
            const seq = ++searchSeq;
            searchResults.innerHTML = '<p class="text-sm text-gray-400">Searching...</p>';
            try {
                const { results } = await searchMovies(q);
                if (seq === searchSeq) renderResults(results || []);
            } catch (err) {
                console.error(err);
                if (seq === searchSeq) searchResults.innerHTML = '<p class="text-sm text-red-400">Movie search is unavailable right now. Please try again in a few minutes.</p>';
            }
        }, 350);
    });
    // Enter in the search box shouldn't submit the whole form.
    searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
    searchResults.addEventListener('click', (e) => {
        const btn = e.target.closest('.pick-btn');
        if (btn) pickMovie(btn.dataset.id);
    });
    // Typing a different title by hand un-links the picked movie.
    movieTitleInput.addEventListener('input', () => {
        if (pickedMovie && movieTitleInput.value.trim() !== pickedMovie.title) clearPick();
    });
    // Arriving from the browse page with ?tmdb=ID preselects that movie.
    const preset = new URLSearchParams(location.search).get('tmdb');
    if (preset && /^\d+$/.test(preset)) pickMovie(preset);
}

// --- DOM Element References ---
const form = document.getElementById('signupForm');
const submitButton = document.getElementById('submitButton');
const responseMessage = document.getElementById('responseMessage');
const timestampContainer = document.getElementById('build-timestamp');
const tempValueDisplay = document.getElementById('tempValue');
const thermostatContainer = document.getElementById('thermostat-container');
const thermostatThumb = document.getElementById('thermostat-thumb');
const temperatureInput = document.getElementById('temperature');

// --- Custom Thermostat Logic ---
const minTemp = 70;
const maxTemp = 80;
let isDragging = false;

function updateThermostat(xPosition) {
    const bounds = thermostatContainer.getBoundingClientRect();
    const percentage = Math.max(0, Math.min(1, (xPosition - bounds.left) / bounds.width));
    const temp = Math.round(percentage * (maxTemp - minTemp) + minTemp);
    
    // Update the visuals
    const visualPercent = (temp - minTemp) / (maxTemp - minTemp) * 100;
    thermostatThumb.style.left = `${visualPercent}%`;
    tempValueDisplay.innerHTML = `${temp}&deg;F`;
    
    // Update the hidden input for form submission
    temperatureInput.value = temp;
}

thermostatContainer.addEventListener('mousedown', (e) => {
    isDragging = true;
    updateThermostat(e.clientX);
});
thermostatContainer.addEventListener('touchstart', (e) => {
    isDragging = true;
    updateThermostat(e.touches[0].clientX);
});
window.addEventListener('mousemove', (e) => {
    if (isDragging) {
        updateThermostat(e.clientX);
    }
});
window.addEventListener('touchmove', (e) => {
    if (isDragging) {
        updateThermostat(e.touches[0].clientX);
    }
});
window.addEventListener('mouseup', () => {
    isDragging = false;
});
window.addEventListener('touchend', () => {
    isDragging = false;
});


// --- Up to 5 suggestions per device, with Remove for your own ---
// Each suggestion records this device's anonymous sign-in id (ownerUid); the database rules let
// that same id remove its own suggestion while it's still pending.
const MAX_SUGGESTIONS = 5;
let mine = [];   // this device's pending suggestions

async function ensureAuth() { if (!auth.currentUser) await signInAnonymously(auth); return auth.currentUser.uid; }

async function loadMine() {
    try {
        const uid = await ensureAuth();
        const snap = await getDocs(query(collection(db, 'movies'), where('ownerUid', '==', uid), where('status', '==', 'pending')));
        mine = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (err) { console.error('Could not load your suggestions:', err); mine = []; }
    renderMine();
}

function renderMine() {
    const box = document.getElementById('my-suggestions');
    const note = document.getElementById('suggestion-count');
    const used = mine.length;
    if (note) note.textContent = used >= MAX_SUGGESTIONS
        ? "You've made all 5 suggestions. Remove one below to suggest a different movie."
        : `You can suggest up to ${MAX_SUGGESTIONS} movies (${MAX_SUGGESTIONS - used} left).`;
    submitButton.disabled = used >= MAX_SUGGESTIONS;
    submitButton.classList.toggle('disabled', used >= MAX_SUGGESTIONS);
    if (!box) return;
    box.innerHTML = used ? `
        <p class="font-cinzel text-brand-gold mb-2">Your suggestions (${used} of ${MAX_SUGGESTIONS})</p>
        ${mine.map(m => `
            <div class="flex items-center gap-3 bg-black/30 border border-yellow-300/10 rounded-lg p-2">
                ${posterImg(m.posterURL, m.movieTitle, 'w-8 h-12')}
                <span class="flex-1 text-sm">${esc(m.movieTitle)}${m.movieYear ? ' <span class="text-gray-400">(' + esc(m.movieYear) + ')</span>' : ''}</span>
                <button type="button" class="unsuggest-btn btn-velvet text-xs py-1 px-2" data-id="${esc(m.id)}">Remove</button>
            </div>`).join('')}` : '';
}

document.addEventListener('click', async (e) => {
    const btn = e.target.closest('.unsuggest-btn');
    if (!btn) return;
    if (btn.dataset.armed !== '1') { btn.dataset.armed = '1'; btn.textContent = 'Tap again to remove'; return; }
    btn.disabled = true; btn.textContent = 'Removing...';
    try { await deleteDoc(doc(db, 'movies', btn.dataset.id)); await loadMine(); }
    catch (err) { console.error(err); btn.disabled = false; btn.dataset.armed = ''; btn.textContent = 'Could not remove'; }
});

// --- Form Submission Logic ---
if (form) {
    form.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        if (!pickedMovie || pickedMovie.title !== movieTitleInput.value) {
            responseMessage.textContent = 'Please find your movie with the search box and tap it, so we can check it can be streamed.';
            responseMessage.classList.add('text-red-400');
            searchInput.focus();
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';
        responseMessage.textContent = '';
        responseMessage.classList.remove('text-green-400', 'text-red-400');

        try {
            const signupData = {
                hostName: document.getElementById('name').value,
                movieTitle: document.getElementById('movie').value,
                noteToDavid: document.getElementById('noteToDavid').value,
                greeting: document.getElementById('greeting').value,
                thermostat: parseInt(temperatureInput.value, 10),
                status: "pending",
                submittedAt: serverTimestamp()
            };
            // Extra details when the movie was picked from search (used by admin to skip poster upload).
            if (pickedMovie && pickedMovie.title === signupData.movieTitle) {
                Object.assign(signupData, {
                    tmdbId: pickedMovie.id,
                    movieYear: pickedMovie.year || null,
                    posterURL: pickedMovie.poster || null,
                    trailerLink: pickedMovie.trailerLink || null,
                    movieTagline: pickedMovie.tagline || '',
                    certification: pickedMovie.certification || null,
                    contentFlags: pickedMovie.contentFlags || [],
                    imdbId: pickedMovie.imdbId || null,
                    runtime: pickedMovie.runtime || null,
                    howWeWatch: howWeWatch(pickedMovie.availability),
                    includedOn: (pickedMovie.availability && pickedMovie.availability.included) || [],
                });
            }

            if (mine.length >= MAX_SUGGESTIONS) throw new Error('LIMIT');
            signupData.ownerUid = await ensureAuth();
            await addDoc(collection(db, "movies"), signupData);
            await loadMine();

            const left = MAX_SUGGESTIONS - mine.length;
            responseMessage.textContent = left > 0
                ? `Success! Your movie has been submitted. You can suggest ${left} more.`
                : 'Success! That was your 5th suggestion. Now go vote for your favorites!';
            responseMessage.classList.add('text-green-400');
            form.reset();
            clearPick();
            searchResults.innerHTML = '';
            
            // Reset thermostat to default 75F
            const defaultPercent = (75 - minTemp) / (maxTemp - minTemp);
            const bounds = thermostatContainer.getBoundingClientRect();
            const defaultX = bounds.left + defaultPercent * bounds.width;
            updateThermostat(defaultX);
            
        } catch (error) {
            console.error('Error adding document: ', error);
            responseMessage.textContent = error.message === 'LIMIT'
                ? "You've already suggested 5 movies. Remove one to suggest another."
                : 'Oops! Something went wrong. Please try again.';
            responseMessage.classList.add('text-red-400');
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = 'Submit Movie Request';
            renderMine();
        }
    });
}

// --- Page Load Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    // Set initial thermostat position to default 75F
    const initialTemp = 75;
    const initialPercent = (initialTemp - minTemp) / (maxTemp - minTemp);
    const bounds = thermostatContainer.getBoundingClientRect();
    const initialX = bounds.left + initialPercent * bounds.width;
    updateThermostat(initialX);

    loadMine();
    // Set visible build timestamp
    if (timestampContainer) {
        timestampContainer.textContent = `Page loaded: ${new Date().toLocaleString()}`;
    }
});

/*
    File: signups.js
    Build Timestamp: 2025-09-18T15:55:00-06:00
*/