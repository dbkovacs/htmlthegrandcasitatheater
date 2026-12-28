/*
    Folder: /
    File: admin.js
    Extension: .js
*/

// --- ADD THIS AT THE TOP ---
import { isAdminAccount } from './admin-auth.js';
import { flagLabels } from './content-icons.js';
import { db, storage, auth } from './firebase-config.js';
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
// --- END ADD ---

import { collection, query, where, getDocs, doc, updateDoc, deleteDoc, orderBy, addDoc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

// --- DOM References ---
const timestampContainer = document.getElementById('build-timestamp');
const submissionsContainer = document.getElementById('submissions-container');
const approvedMoviesContainer = document.getElementById('approved-movies-container');
const exportCsvButton = document.getElementById('export-csv-button');
const homepageModeToggle = document.getElementById('homepage-mode-toggle');
const homepageModeStatus = document.getElementById('homepage-mode-status');
const homepageModeDescription = document.getElementById('homepage-mode-description');

// --- ADD THIS AUTH GUARD ---
const logoutButton = document.getElementById('logout-button');


function checkAuth() {
    onAuthStateChanged(auth, (user) => {
        if (!user) {
            // No user is signed in, redirect to login.
            console.log("No user signed in. Redirecting to login.");
            window.location.href = 'login.html';
        } else {
            // User is signed in. NOW, check if they are an admin.
            isAdminAccount(user).then((ok) => {
                if (ok) {
                    // The database confirmed admin access
                    initializePage();
                } else {
                    console.warn('Signed-in account is not an admin. Signing out.');
                    signOut(auth).then(() => { window.location.href = 'login.html?error=auth'; });
                }
            });
        }
    });
}
// --- END ADD ---


// --- In-memory store for movie data ---
let approvedMovies = [];
const flatpickrOptions = {
    dateFormat: "Y-m-d",
    altInput: true,
    altFormat: "F j, Y",
};

// ===================================================================
// === HOMEPAGE DISPLAY MODE LOGIC (NEW: FIREBASE-BACKED)
// ===================================================================
async function initializeHomepageMode() {
    const settingsRef = doc(db, 'settings', 'homepage');
    try {
        const docSnap = await getDoc(settingsRef);
        if (docSnap.exists() && docSnap.data().mode === 'temporary') {
            updateHomepageUIMode('temporary');
            // Ensure toggle exists before accessing checked property
            if (homepageModeToggle) homepageModeToggle.checked = true;
        } else {
            updateHomepageUIMode('regular');
             // Ensure toggle exists before accessing checked property
            if (homepageModeToggle) homepageModeToggle.checked = false;
        }
    } catch (error) {
        console.error("Error fetching homepage mode:", error);
        updateHomepageUIMode('regular'); // Default to regular mode on error
    }
}

function updateHomepageUIMode(mode) {
    // Ensure status elements exist before updating
    if (homepageModeStatus && homepageModeDescription) {
        if (mode === 'temporary') {
            homepageModeStatus.textContent = 'Special Announcement';
            homepageModeDescription.textContent = 'The homepage is showing a temporary message about schedule changes.';
        } else {
            homepageModeStatus.textContent = 'Regular Schedule';
            homepageModeDescription.textContent = 'The homepage is showing the normal movie schedule.';
        }
    }
}

async function handleHomepageToggleChange(e) {
    const isTemporary = e.target.checked;
    const newMode = isTemporary ? 'temporary' : 'regular';
    const settingsRef = doc(db, 'settings', 'homepage');

    try {
        await setDoc(settingsRef, { mode: newMode });
        updateHomepageUIMode(newMode);
        console.log(`Homepage mode set to: ${newMode}`);
    } catch (error) {
        console.error("Error updating homepage mode:", error);
        alert("Failed to update homepage mode. Please try again.");
        // Revert the toggle on failure
        e.target.checked = !isTemporary;
    }
}


// ===================================================================
// === PENDING SUBMISSIONS LOGIC
// ===================================================================
async function loadSubmissions() {
    // Ensure container exists before proceeding
    if (!submissionsContainer) return;
    submissionsContainer.innerHTML = '<p class="text-gray-400">Loading submissions...</p>';
    try {
        const q = query(collection(db, 'movies'), where("status", "==", "pending"));
        const querySnapshot = await getDocs(q);

        if (querySnapshot.empty) {
            submissionsContainer.innerHTML = '<p class="text-gray-400">No pending submissions found.</p>';
            return;
        }

        // Who picked each suggestion (first names from movieFans; one pick per person per movie).
        const votesByMovie = {};
        try {
            const fanSnap = await getDocs(collection(db, 'movieFans'));
            fanSnap.forEach(d => {
                const f = d.data();
                (votesByMovie[f.movieId] = votesByMovie[f.movieId] || []).push(f.firstName || 'someone');
            });
        } catch (err) { console.warn('Could not load picks:', err); }

        // Most-voted suggestions first.
        const pendingDocs = [];
        querySnapshot.forEach(d => pendingDocs.push(d));
        pendingDocs.sort((a, b) => (votesByMovie[b.id] || []).length - (votesByMovie[a.id] || []).length);

        submissionsContainer.innerHTML = ''; // Clear loading message
        pendingDocs.forEach((doc) => {
            const movie = doc.data();
            const movieId = doc.id;
            const movieCard = document.createElement('div');
            movieCard.className = 'bg-black/40 p-6 rounded-lg border border-yellow-300/10 space-y-4';
            movieCard.setAttribute('data-id', movieId);
            movieCard.setAttribute('data-picked-by', [...new Set(votesByMovie[movieId] || [])].join(', '));
            if (movie.posterURL) movieCard.setAttribute('data-poster', movie.posterURL);
            movieCard.innerHTML = `
                <div>
                    <h4 class="font-cinzel text-2xl text-brand-gold">${movie.movieTitle}</h4>
                    <p class="text-sm text-gray-400">First suggested by ${movie.hostName || 'family'}${movie.movieYear ? ` | ${movie.movieYear}` : ''}${movie.certification ? ` | ${movie.certification}` : ''}</p>
                    <p class="text-sm mt-1 text-brand-gold font-semibold">Picked by ${(votesByMovie[movieId] || []).length}${(votesByMovie[movieId] || []).length ? `: <span class="font-normal text-gray-300">${(votesByMovie[movieId] || []).join(', ')}</span>` : ''}</p>
                    ${flagLabels(movie.contentFlags).length ? `<p class="text-sm mt-1 text-red-300">Why it's rated: ${flagLabels(movie.contentFlags).join(', ')}</p>` : ''}
                    ${movie.howWeWatch ? `<p class="text-sm mt-1 ${movie.howWeWatch === 'included' ? 'text-green-300' : 'text-amber-300'}">${movie.howWeWatch === 'included' ? 'Included: ' + (movie.includedOn || []).join(', ') : movie.howWeWatch === 'rent' ? 'Needs to be rented' : movie.howWeWatch === 'buy' ? 'Needs to be bought' : 'Not streaming anywhere right now'}</p>` : ''}
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label for="showDate-${movieId}" class="block text-xs font-medium text-gray-300 mb-1 font-cinzel tracking-wider">Show Date</label>
                        <input type="text" id="showDate-${movieId}" class="show-date-input w-full bg-black/30 border-yellow-300/20 text-white rounded-lg p-2 focus:ring-1 focus:ring-yellow-300 focus:border-yellow-300 transition">
                    </div>
                    <div>
                        <label for="trailerLink-${movieId}" class="block text-xs font-medium text-gray-300 mb-1 font-cinzel tracking-wider">Trailer Link</label>
                        <input type="url" id="trailerLink-${movieId}" class="trailer-link-input w-full bg-black/30 border-yellow-300/20 text-white rounded-lg p-2 focus:ring-1 focus:ring-yellow-300 focus:border-yellow-300 transition" placeholder="https://youtube.com/watch?v=..." value="${movie.trailerLink || ''}">
                    </div>
                </div>
                <div>
                    <label for="temp-${movieId}" class="block text-xs font-medium text-gray-300 mb-1 font-cinzel tracking-wider">Theater Temp (&deg;F)</label>
                    <input type="number" id="temp-${movieId}" min="65" max="85" value="${movie.thermostat || 74}" class="temp-input w-28 bg-black/30 border-yellow-300/20 text-white rounded-lg p-2 focus:ring-1 focus:ring-yellow-300 focus:border-yellow-300 transition">
                </div>
                <div>
                    <label for="mpaReason-${movieId}" class="block text-xs font-medium text-gray-300 mb-1 font-cinzel tracking-wider">Official MPA reason (optional)</label>
                    <input type="text" id="mpaReason-${movieId}" class="mpa-reason-input w-full bg-black/30 border-yellow-300/20 text-white rounded-lg p-2 focus:ring-1 focus:ring-yellow-300 focus:border-yellow-300 transition" placeholder="e.g., Rated PG-13 for violence and some language" value="${(movie.mpaReason || '').replace(/"/g, '&quot;')}">
                    <p class="text-xs text-gray-400 mt-1">Copy it from ${movie.imdbId ? `<a href="https://www.imdb.com/title/${movie.imdbId}/parentalguide" target="_blank" rel="noopener" class="underline">IMDb's Parents Guide</a> (top of the page)` : `IMDb's Parents Guide (top of the page)`} or <a href="https://www.filmratings.com/" target="_blank" rel="noopener" class="underline">filmratings.com</a>. It shows word-for-word with icons.</p>
                </div>
                <div>
                    <label for="posterFile-${movieId}" class="block text-xs font-medium text-gray-300 mb-1 font-cinzel tracking-wider">Movie Poster</label>
                    <div class="poster-upload-area" id="posterArea-${movieId}">
                        <span>${movie.posterURL ? 'Using poster from movie search (drop a file to replace)' : 'Drag & Drop Poster Here'}</span>
                    </div>
                    <input type="file" id="posterFile-${movieId}" class="poster-file-input" accept="image/*" style="display:none;">
                </div>
                <div class="flex gap-4 pt-2">
                    <button class="btn-velvet primary approve-btn flex-1">Approve</button>
                    <button class="btn-velvet decline-btn flex-1">Decline</button>
                </div>
            `;
            submissionsContainer.appendChild(movieCard);
            
            const dateInput = movieCard.querySelector('.show-date-input');
             // Ensure flatpickr is defined before calling
            if (dateInput && typeof flatpickr === 'function') {
                 flatpickr(dateInput, flatpickrOptions);
            } else if (dateInput) {
                console.warn('flatpickr library not loaded or defined when trying to initialize date input.');
            }
        });
    } catch (error) {
        // --- ENHANCED ERROR LOGGING ---
        console.error("Full Firebase Error (admin.js - loadSubmissions):", error);
        if (error.code === 'failed-precondition' && error.message.includes('index')) {
            const urlMatch = error.message.match(/(https:\/\/console\.firebase\.google\.com\S+)/);
            const indexUrl = (urlMatch && urlMatch[0]) ? urlMatch[0].replace('"', '') : '#';
            let friendlyMessage = `
                <div class="p-4 bg-red-900/30 rounded-lg border border-red-500/50">
                    <p class="font-bold mb-2 text-lg text-red-300">Configuration Required: Database Index Missing</p>
                    <p class="text-sm text-gray-400">The 'Pending Submissions' query needs a new database index.</p>
                    <p class="text-sm mt-2">Click the button below to create it automatically in your Firebase console:</p>
                    <a href="${indexUrl}" target="_blank" class="inline-block mt-4 px-6 py-2 bg-yellow-500 text-black font-bold rounded-lg hover:bg-yellow-400 transition-colors">Create Index Now</a>
                </div>
            `;
            submissionsContainer.innerHTML = friendlyMessage;
        } else {
            submissionsContainer.innerHTML = `<p class="text-red-400">Error loading submissions: ${error.message}</p>`;
        }
        // --- END ENHANCED LOGGING ---
    }
}

// Add event listeners only if the container exists
if (submissionsContainer) {
    submissionsContainer.addEventListener('click', async (e) => {
        const card = e.target.closest('.bg-black\\/40');
        if (!card) return;
        const movieId = card.getAttribute('data-id');
        if (e.target.classList.contains('approve-btn')) {
            e.target.textContent = 'Approving...'; e.target.disabled = true;
            const showDate = card.querySelector('.show-date-input').value;
            const trailerLink = card.querySelector('.trailer-link-input').value;
            const posterFile = card.querySelector('.poster-file-input').files[0];
            const existingPoster = card.getAttribute('data-poster');
            if (!showDate || (!posterFile && !existingPoster)) {
                e.target.textContent = !showDate ? 'Pick a show date first' : 'Add a poster first';
                e.target.disabled = false;
                setTimeout(() => { if (e.target.isConnected) e.target.textContent = 'Approve'; }, 3000);
                return;
            }
            try {
                let posterURL = existingPoster;
                if (posterFile) {
                    const posterRef = ref(storage, `posters/${movieId}_${posterFile.name}`);
                    await uploadBytes(posterRef, posterFile);
                    posterURL = await getDownloadURL(posterRef);
                }
                const mpaReason = (card.querySelector('.mpa-reason-input')?.value || '').trim();
                const thermostat = parseInt(card.querySelector('.temp-input')?.value, 10) || 74;
                const pickedBy = card.getAttribute('data-picked-by') || '';
                const extra = pickedBy ? { pickedBy, hostName: pickedBy } : {};
                await updateDoc(doc(db, 'movies', movieId), { status: 'Approved', showDate, trailerLink, posterURL, mpaReason, thermostat, ...extra }); 
                loadSubmissions();
                loadApprovedMovies();
            } catch (error) {
                console.error('Error approving movie:', error);
                e.target.textContent = 'Approve failed - try again'; e.target.disabled = false;
            }
        }
        if (e.target.classList.contains('decline-btn')) {
            // Two taps instead of a browser confirm() pop-up (those can be silently blocked).
            const btn = e.target;
            if (btn.dataset.armed !== '1') {
                btn.dataset.armed = '1';
                btn.textContent = 'Tap again to decline';
                btn.classList.add('primary');
                setTimeout(() => { if (btn.isConnected && btn.dataset.armed === '1') { btn.dataset.armed = ''; btn.textContent = 'Decline'; btn.classList.remove('primary'); } }, 5000);
                return;
            }
            btn.disabled = true;
            btn.textContent = 'Declining...';
            try {
                await deleteDoc(doc(db, 'movies', movieId));
                // Clear this suggestion's picks (and any old-style votes) too.
                const [fansSnap, votes] = await Promise.all([
                    getDocs(query(collection(db, 'movieFans'), where('movieId', '==', movieId))),
                    getDocs(query(collection(db, 'movieVotes'), where('movieId', '==', movieId))).catch(() => ({ docs: [] })),
                ]);
                await Promise.all([...fansSnap.docs, ...votes.docs].map(v => deleteDoc(v.ref)));
                loadSubmissions();
            } catch (error) {
                console.error('Error declining movie:', error);
                btn.disabled = false;
                btn.dataset.armed = '';
                btn.textContent = 'Decline failed - try again';
            }
        }
    });
    submissionsContainer.addEventListener('dragover', (e) => { e.preventDefault(); const area = e.target.closest('.poster-upload-area'); if (area) area.classList.add('drag-over'); });
    submissionsContainer.addEventListener('dragleave', (e) => { const area = e.target.closest('.poster-upload-area'); if (area) area.classList.remove('drag-over'); });
    submissionsContainer.addEventListener('drop', (e) => { e.preventDefault(); const area = e.target.closest('.poster-upload-area'); if (area) { area.classList.remove('drag-over'); const fileInput = area.nextElementSibling; if (e.dataTransfer.files.length > 0) { fileInput.files = e.dataTransfer.files; area.querySelector('span').textContent = e.dataTransfer.files[0].name; } } });
}

// ===================================================================
// === APPROVED MOVIES LOGIC
// ===================================================================
async function loadApprovedMovies() {
     // Ensure container exists before proceeding
    if (!approvedMoviesContainer) return;
    try {
        const q = query(collection(db, 'movies'), where("status", "==", "Approved"), orderBy("showDate", "desc"));
        const querySnapshot = await getDocs(q);
        
        const moviesPromises = querySnapshot.docs.map(async (movieDoc) => {
            const movieData = { id: movieDoc.id, ...movieDoc.data() };
            const reservationsRef = collection(db, 'movies', movieDoc.id, 'reservations');
            const reservationsSnapshot = await getDocs(reservationsRef);
            movieData.reservations = reservationsSnapshot.docs.map(resDoc => ({ id: resDoc.id, ...resDoc.data() }));
            return movieData;
        });

        approvedMovies = await Promise.all(moviesPromises);

        approvedMoviesContainer.innerHTML = ''; // Clear previous content
        if (approvedMovies.length === 0) {
            approvedMoviesContainer.innerHTML = '<p class="text-gray-400">No approved movies found.</p>';
            return;
        }

        const now = new Date();
        now.setHours(0, 0, 0, 0);

        let currentMovie = null;

        const upcomingOrTodayMovies = approvedMovies.filter(movie => {
            const movieDate = new Date(movie.showDate + 'T00:00:00'); // Ensure correct date comparison
            return movieDate >= now;
        });

        if (upcomingOrTodayMovies.length > 0) {
            upcomingOrTodayMovies.sort((a, b) => new Date(a.showDate) - new Date(b.showDate));
            currentMovie = upcomingOrTodayMovies[0];
        } else if (approvedMovies.length > 0) {
            // If no upcoming, the most recent past one is the "current" for display purposes
             // approvedMovies is already sorted desc by date, so the first is the most recent
            currentMovie = approvedMovies[0];
        }
        
        const currentMovieDateObject = currentMovie ? new Date(currentMovie.showDate + 'T00:00:00') : null;

        approvedMovies.forEach(movie => {
            let status = 'past';
            const movieDate = new Date(movie.showDate + 'T00:00:00'); // Ensure correct date comparison

            if (currentMovie && movie.id === currentMovie.id) {
                 // Check if it's actually in the future or today vs. just the most recent past one
                 if (movieDate >= now) {
                     status = 'current';
                 } else {
                     status = 'past'; // Still mark as past if it's the most recent but already occurred
                 }
            } else if (movieDate > now) { // Any movie after today is upcoming
                 status = 'upcoming';
             }
            
            const card = document.createElement('div');
            card.className = 'approved-movie-card';
            card.setAttribute('data-id', movie.id);
            card.innerHTML = createApprovedCardView(movie, status);
            approvedMoviesContainer.appendChild(card);
        });
    } catch (error) {
        // --- ENHANCED ERROR LOGGING ---
        console.error("Full Firebase Error (admin.js - loadApprovedMovies):", error);
        if (error.code === 'failed-precondition' && error.message.includes('index')) {
            const urlMatch = error.message.match(/(https:\/\/console\.firebase\.google\.com\S+)/);
            const indexUrl = (urlMatch && urlMatch[0]) ? urlMatch[0].replace('"', '') : '#';
            let friendlyMessage = `
                <div class="p-4 bg-red-900/30 rounded-lg border border-red-500/50">
                    <p class="font-bold mb-2 text-lg text-red-300">Configuration Required: Database Index Missing</p>
                    <p class="text-sm text-gray-400">The 'Approved & Scheduled' query (which sorts by 'status' and 'showDate') needs a new database index.</p>
                    <p class="text-sm mt-2">Click the button below to create it automatically in your Firebase console:</p>
                    <a href="${indexUrl}" target="_blank" class="inline-block mt-4 px-6 py-2 bg-yellow-500 text-black font-bold rounded-lg hover:bg-yellow-400 transition-colors">Create Index Now</a>
                </div>
            `;
            approvedMoviesContainer.innerHTML = friendlyMessage;
        } else {
            approvedMoviesContainer.innerHTML = `<p class="text-red-400">Error loading approved movies: ${error.message}</p>`;
        }
        // --- END ENHANCED LOGGING ---
    }
}

function createApprovedCardView(movie, status) {
    const reservationCount = (movie.reservations && movie.reservations.length > 0) ? `(${movie.reservations.length} reservations)` : '(No reservations)';
    return `
        <div class="status-flag status-flag-${status}"></div>
        <div class="pl-4">
             <div class="flex justify-between items-start">
                <div>
                    <h4 class="font-cinzel text-xl text-brand-gold">${movie.movieTitle}</h4>
                    <p class="text-sm text-gray-400">Hosted by ${movie.hostName} on ${movie.showDate} ${reservationCount}</p>
                </div>
                <button class="btn-velvet text-xs edit-btn">Edit</button>
            </div>
        </div>
    `;
}

function createReservationRowHtml(reservation) {
    let seatDisplay = '';
    const seatsData = reservation.seats; 

    // Handle both old string format and new object array format
    if (Array.isArray(seatsData)) {
        seatDisplay = seatsData.map(seatItem => {
            // Check if it's the new object format
            if (typeof seatItem === 'object' && seatItem !== null && seatItem.hasOwnProperty('id')) {
                return seatItem.id;
            // Fallback for potentially old string data within the array
            } else if (typeof seatItem === 'string') {
                return seatItem;
            }
            return ''; // Handle unexpected formats gracefully
        }).filter(s => s !== '').sort().join(', '); // Sort for consistency
    } else if (typeof seatsData === 'string') { // Handle legacy string format
        seatDisplay = seatsData.split(',').map(s => s.trim()).filter(s => s !== '').sort().join(', ');
    }
    // Note: The old object format { A1: true, B2: true } is less likely but could be handled too if needed

    return `
        <tr class="reservation-row" data-res-id="${reservation.id}">
            <td><input type="text" value="${reservation.name || ''}" class="res-input-name w-full bg-black/30 border-yellow-300/20 text-white rounded-lg p-1 text-sm"></td>
            <td><input type="text" value="${seatDisplay}" class="res-input-seats w-full bg-black/30 border-yellow-300/20 text-white rounded-lg p-1 text-sm" placeholder="e.g. A1, B2, C3"></td>
            <td class="text-right">
                <button class="btn-velvet text-xs save-reservation-btn primary mr-1" data-res-id="${reservation.id}">Save</button>
                <button class="btn-velvet text-xs delete-reservation-btn" data-res-id="${reservation.id}">Delete</button>
            </td>
        </tr>
    `;
}

function createEditFormView(movie) {
    const reservationsTableRows = (movie.reservations && movie.reservations.length > 0)
        ? movie.reservations.map(res => createReservationRowHtml(res)).join('')
        : '<tr><td colspan="3" class="text-center text-gray-400 py-3">No reservations found.</td></tr>';

    return `
        <div class="space-y-4">
            <h4 class="font-cinzel text-xl text-brand-gold">Editing: ${movie.movieTitle}</h4>
            <div class="edit-form-grid">
                <div class="col-span-2"><label for="edit-movieTitle-${movie.id}">Movie Title</label><input type="text" id="edit-movieTitle-${movie.id}" value="${movie.movieTitle || ''}"></div>
                <div><label for="edit-hostName-${movie.id}">Picked By</label><input type="text" id="edit-hostName-${movie.id}" value="${movie.hostName || ''}"></div>
                <div><label for="edit-showDate-${movie.id}">Show Date</label><input type="text" id="edit-showDate-${movie.id}" class="show-date-input" value="${movie.showDate || ''}"></div>
                <div><label for="edit-thermostat-${movie.id}">Theater Temp (&deg;F)</label><input type="number" min="65" max="85" id="edit-thermostat-${movie.id}" value="${movie.thermostat || 74}"></div>
                <div class="col-span-2"><label for="edit-greeting-${movie.id}">Greeting (optional)</label><textarea id="edit-greeting-${movie.id}">${movie.greeting || ''}</textarea></div>
                <div class="col-span-2"><label for="edit-movieTagline-${movie.id}">Tagline</label><input type="text" id="edit-movieTagline-${movie.id}" value="${movie.movieTagline || ''}"></div>
                <div class="col-span-2"><label for="edit-mpaReason-${movie.id}">Official MPA reason</label><input type="text" id="edit-mpaReason-${movie.id}" placeholder="e.g., Rated PG-13 for violence and some language" value="${(movie.mpaReason || '').replace(/"/g, '&quot;')}"></div>
                <div class="col-span-2"><label for="edit-trailerLink-${movie.id}">Trailer Link (YouTube)</label><input type="url" id="edit-trailerLink-${movie.id}" value="${movie.trailerLink || ''}"></div>
                <div class="col-span-2"><label for="edit-posterURL-${movie.id}">Poster Image URL</label><input type="url" id="edit-posterURL-${movie.id}" value="${movie.posterURL || ''}"></div>
                <div class="flex items-center gap-2"><input type="checkbox" id="edit-isAdultsOnly-${movie.id}" ${movie.isAdultsOnly ? 'checked' : ''}><label for="edit-isAdultsOnly-${movie.id}" class="mb-0">Is Adults Only?</label></div>
            </div>

            <div class="pt-4 border-t border-yellow-300/10 mt-4 space-y-3">
                <h5 class="font-cinzel text-lg text-brand-gold">Reservations</h5>
                <div class="overflow-x-auto">
                    <table class="w-full text-left table-auto reservation-table">
                        <thead>
                            <tr class="text-xs text-gray-300 uppercase bg-black/20">
                                <th class="py-2 px-3">Name</th>
                                <th class="py-2 px-3">Seats</th>
                                <th class="py-2 px-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody id="reservations-table-body-${movie.id}">
                            ${reservationsTableRows}
                        </tbody>
                    </table>
                </div>
                 <button class="btn-velvet text-xs add-reservation-btn mt-2">Add Manual Reservation</button>
            </div>


            <div class="flex gap-4 pt-4 border-t border-yellow-300/10">
                <button class="btn-velvet primary save-btn flex-1">Save All Movie Changes</button>
                <button class="btn-velvet cancel-btn flex-1">Cancel</button>
            </div>
        </div>
    `;
}

// Add event listeners only if the container exists
if (approvedMoviesContainer) {
    approvedMoviesContainer.addEventListener('click', async (e) => {
        const card = e.target.closest('.approved-movie-card');
        if (!card) return;
        const movieId = card.getAttribute('data-id');

        // --- Movie Card Actions ---
        if (e.target.classList.contains('edit-btn')) {
            const movieData = approvedMovies.find(m => m.id === movieId);
            if (!movieData) return;
            card.innerHTML = createEditFormView(movieData);
            const dateInput = card.querySelector(`#edit-showDate-${movieId}`);
             // Ensure flatpickr is defined before calling
            if (dateInput && typeof flatpickr === 'function') {
                 flatpickr(dateInput, flatpickrOptions);
            } else if (dateInput) {
                console.warn('flatpickr library not loaded or defined when trying to initialize date input.');
            }
        }
        if (e.target.classList.contains('save-btn')) {
             e.target.textContent = 'Saving...'; e.target.disabled = true;
            const updatedData = {
                movieTitle: card.querySelector(`#edit-movieTitle-${movieId}`).value,
                hostName: card.querySelector(`#edit-hostName-${movieId}`).value,
                showDate: card.querySelector(`#edit-showDate-${movieId}`).value,
                greeting: card.querySelector(`#edit-greeting-${movieId}`).value,
                movieTagline: card.querySelector(`#edit-movieTagline-${movieId}`).value,
                trailerLink: card.querySelector(`#edit-trailerLink-${movieId}`).value,
                posterURL: card.querySelector(`#edit-posterURL-${movieId}`).value,
                isAdultsOnly: card.querySelector(`#edit-isAdultsOnly-${movieId}`).checked,
                mpaReason: (card.querySelector(`#edit-mpaReason-${movieId}`)?.value || '').trim(),
                thermostat: parseInt(card.querySelector(`#edit-thermostat-${movieId}`)?.value, 10) || 74,
            };
            try {
                await updateDoc(doc(db, 'movies', movieId), updatedData);
                alert("Movie details saved successfully!");
                loadApprovedMovies(); // Reload to show updated view
            } catch (error) {
                console.error("Error updating movie document:", error);
                alert("Failed to save movie details.");
                 e.target.textContent = 'Save All Movie Changes'; e.target.disabled = false;
            }
        }
        if (e.target.classList.contains('cancel-btn')) {
            loadApprovedMovies(); // Reload to discard changes and show original view
        }

         // --- Add Manual Reservation Button ---
        if (e.target.classList.contains('add-reservation-btn')) {
            const tableBody = card.querySelector(`#reservations-table-body-${movieId}`);
            if (tableBody) {
                // Check if an empty row already exists to prevent multiple adds
                const existingEmptyRow = tableBody.querySelector('.new-reservation-row');
                if (!existingEmptyRow) {
                    const newRow = document.createElement('tr');
                    newRow.className = 'reservation-row new-reservation-row'; // Add a class to identify new rows
                    newRow.innerHTML = `
                        <td><input type="text" value="" class="res-input-name w-full bg-black/30 border-yellow-300/20 text-white rounded-lg p-1 text-sm" placeholder="New Guest Name"></td>
                        <td><input type="text" value="" class="res-input-seats w-full bg-black/30 border-yellow-300/20 text-white rounded-lg p-1 text-sm" placeholder="e.g. A1, B2"></td>
                        <td class="text-right">
                            <button class="btn-velvet text-xs save-new-reservation-btn primary mr-1">Save New</button>
                            <button class="btn-velvet text-xs cancel-new-reservation-btn">Cancel</button>
                        </td>
                    `;
                    // Insert at the beginning or end as preferred
                    tableBody.appendChild(newRow); // Appends to the end
                    newRow.querySelector('.res-input-name').focus(); // Focus on the name input
                }
            }
        }

        // --- Save NEW Manual Reservation Button ---
        if (e.target.classList.contains('save-new-reservation-btn')) {
             const button = e.target;
             button.textContent = 'Saving...';
             button.disabled = true;

             const row = button.closest('.new-reservation-row');
             if (!row) return;

             const name = row.querySelector('.res-input-name').value.trim();
             const seatsInput = row.querySelector('.res-input-seats').value.trim();
             const seatStrings = seatsInput ? seatsInput.split(',').map(s => s.trim().toUpperCase()).filter(s => s !== '') : [];

             if (!name || seatStrings.length === 0) {
                 alert('Please enter a name and at least one seat (e.g., A1, B2).');
                 button.textContent = 'Save New';
                 button.disabled = false;
                 return;
             }

             // Convert seat strings to the required object format
             const seats = seatStrings.map(seatId => {
                 const seatRow = seatId.charAt(0);
                 const seatNumber = parseInt(seatId.slice(1), 10);
                 // Basic validation (optional but good)
                 if (!seatRow.match(/[A-Z]/) || isNaN(seatNumber)) {
                     throw new Error(`Invalid seat format: ${seatId}`); // Throw error to stop saving
                 }
                 return { id: seatId, row: seatRow, number: seatNumber };
             });

             try {
                 const reservationsRef = collection(db, 'movies', movieId, 'reservations');
                 await addDoc(reservationsRef, {
                     name: name,
                     seats: seats, // Save the array of seat objects
                     timestamp: serverTimestamp() // Add timestamp if needed
                 });
                 alert("New reservation added successfully!");
                 loadApprovedMovies(); // Reload to show the updated list including the new one
             } catch (error) {
                 console.error("Error adding new reservation:", error);
                 alert(`Failed to add reservation: ${error.message}`);
                 button.textContent = 'Save New';
                 button.disabled = false;
             }
        }

        // --- Cancel NEW Manual Reservation Button ---
        if (e.target.classList.contains('cancel-new-reservation-btn')) {
            const row = e.target.closest('.new-reservation-row');
            if (row) {
                row.remove(); // Just remove the row from the DOM
            }
        }


        // --- Reservation Table Actions (Save Existing / Delete Existing) ---
        if (e.target.classList.contains('save-reservation-btn')) {
            const button = e.target;
            button.textContent = 'Saving...';
            button.disabled = true;

            const row = button.closest('.reservation-row');
            if (!row) return;

            const resId = row.getAttribute('data-res-id');
             if (!resId) { // Should not happen for existing saves, but good check
                 console.error("Missing reservation ID for saving.");
                 button.textContent = 'Save'; button.disabled = false; return;
             }

            const name = row.querySelector('.res-input-name').value.trim();
            const seatsInput = row.querySelector('.res-input-seats').value.trim();
             const seatStrings = seatsInput ? seatsInput.split(',').map(s => s.trim().toUpperCase()).filter(s => s !== '') : [];


            if (!name || seatStrings.length === 0) {
                alert('Please fill in name and at least one seat (e.g., A1, B2).');
                button.textContent = 'Save';
                button.disabled = false;
                return;
            }

            // Convert seat strings to the required object format
             const seats = seatStrings.map(seatId => {
                 const seatRow = seatId.charAt(0);
                 const seatNumber = parseInt(seatId.slice(1), 10);
                 if (!seatRow.match(/[A-Z]/) || isNaN(seatNumber)) {
                      throw new Error(`Invalid seat format: ${seatId}`);
                 }
                 return { id: seatId, row: seatRow, number: seatNumber };
             });

            try {
                const reservationDocRef = doc(db, 'movies', movieId, 'reservations', resId);
                await updateDoc(reservationDocRef, { name, seats }); // Update with array of objects
                loadApprovedMovies(); // Reload to reflect changes
            } catch (error) {
                console.error("Error updating reservation:", error);
                alert(`Failed to update reservation: ${error.message}`);
                button.textContent = 'Save';
                button.disabled = false;
            }
        }

        if (e.target.classList.contains('delete-reservation-btn')) {
            // Two taps instead of a confirm() pop-up.
            if (e.target.dataset.armed !== '1') {
                e.target.dataset.armed = '1';
                e.target.textContent = 'Tap again';
                setTimeout(() => { if (e.target.isConnected && e.target.dataset.armed === '1') { e.target.dataset.armed = ''; e.target.textContent = 'Delete'; } }, 5000);
                return;
            }
            {
                const button = e.target;
                button.textContent = 'Deleting...';
                button.disabled = true;

                const row = button.closest('.reservation-row');
                if (!row) return;

                const resId = row.getAttribute('data-res-id');
                 if (!resId) { // Should not happen, but good check
                     console.error("Missing reservation ID for deleting.");
                      button.textContent = 'Delete'; button.disabled = false; return;
                 }


                try {
                    const reservationDocRef = doc(db, 'movies', movieId, 'reservations', resId);
                    await deleteDoc(reservationDocRef);
                    alert("Reservation deleted successfully!");
                    loadApprovedMovies(); // Reload to remove the row visually
                } catch (error) {
                    console.error("Error deleting reservation:", error);
                    alert("Failed to delete reservation.");
                    button.textContent = 'Delete';
                    button.disabled = false;
                }
            }
        }
    });
}

// ===================================================================
// === CSV EXPORT LOGIC (NEW IMPLEMENTATION)
// ===================================================================
function formatCSVRow(items) {
    return items.map(item => {
        let str = String(item === null || item === undefined ? '' : item);
        // Escape double quotes by doubling them, and wrap field in quotes if it contains comma, newline, or double quote
        if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
            str = `"${str.replace(/"/g, '""')}"`;
        }
        return str;
    }).join(',');
}

async function exportMoviesToCSV() {
     // Ensure button exists before proceeding
    if (!exportCsvButton) return;
    exportCsvButton.disabled = true;
    exportCsvButton.textContent = 'Exporting...';
    try {
        // Step 1: Get the complete seating layout from Firestore
        const layoutDoc = await getDoc(doc(db, "layouts", "default"));
        if (!layoutDoc.exists()) {
            alert("Default seating layout not found. Cannot generate export.");
             exportCsvButton.disabled = false; exportCsvButton.textContent = 'Export All to CSV'; // Re-enable button
            return;
        }
        // Get all seat IDs and sort them consistently (e.g., A1, A2, B1, B2...)
        const allSeatIds = layoutDoc.data().seats.map(s => s.id).sort((a, b) => {
            const rowA = a.charAt(0);
            const numA = parseInt(a.slice(1));
            const rowB = b.charAt(0);
            const numB = parseInt(b.slice(1));
            if (rowA < rowB) return -1;
            if (rowA > rowB) return 1;
            return numA - numB;
        });

        // Step 2: Fetch all approved movies
        const moviesQuery = query(collection(db, 'movies'), where("status", "==", "Approved"), orderBy("showDate", "desc"));
        const querySnapshot = await getDocs(moviesQuery);

        if (querySnapshot.empty) {
            alert("No movies found to export.");
            exportCsvButton.disabled = false; exportCsvButton.textContent = 'Export All to CSV'; // Re-enable button
            return;
        }

        // Step 3: Create dynamic headers with base movie info + all seat IDs
        const baseHeaders = ['Movie_ID', 'ShowDate', 'Movie_Title', 'HostName'];
        const headers = [...baseHeaders, ...allSeatIds];
        let csvContent = formatCSVRow(headers) + "\r\n";

        // Step 4: Process each movie to create its row
        for (const movieDoc of querySnapshot.docs) {
            const movie = movieDoc.data();
            const baseMovieData = [
                movieDoc.id,
                movie.showDate || '',
                movie.movieTitle || '',
                movie.hostName || ''
            ];

            // Fetch all reservations for this specific movie
            const reservationsRef = collection(db, 'movies', movieDoc.id, 'reservations');
            const reservationsSnapshot = await getDocs(reservationsRef);
            const reservations = reservationsSnapshot.docs.map(resDoc => resDoc.data());

            // Create a map of { SeatID: "Reserver Name" } for this movie
            const seatReservationMap = {};
            reservations.forEach(res => {
                // Handle both array of objects and legacy string format
                 if (res.seats && Array.isArray(res.seats)) {
                     res.seats.forEach(seat => {
                         if (seat && seat.id) { // New format {id: "A1", ...}
                             seatReservationMap[seat.id] = res.name;
                         } else if (typeof seat === 'string') { // Old format ["A1", "B2"]
                             seatReservationMap[seat] = res.name;
                         }
                     });
                 } else if (res.seats && typeof res.seats === 'string') { // Legacy "A1, B2"
                     res.seats.split(',').forEach(seatId => {
                         const trimmedId = seatId.trim();
                         if (trimmedId) seatReservationMap[trimmedId] = res.name;
                     });
                 }
            });

            // For each possible seat, find the reserver's name or leave it blank
            const seatRowData = allSeatIds.map(seatId => seatReservationMap[seatId] || '');
            
            // Combine movie data with the seat data to form a complete row
            const rowData = [...baseMovieData, ...seatRowData];
            csvContent += formatCSVRow(rowData) + "\r\n";
        }

        // Step 5: Create and download the CSV file
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        const url = URL.createObjectURL(blob);
        link.setAttribute("href", url);
        const timestamp = new Date().toISOString().slice(0, 10); // Format YYYY-MM-DD
        link.setAttribute("download", `theater_seating_export_${timestamp}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        // No alert needed on success, button text change is enough feedback

    } catch (error) {
        console.error("Error exporting to CSV:", error);
        alert("An error occurred during the export. Check the console for details.");
    } finally {
        // Ensure button is re-enabled even if there's an error
        exportCsvButton.disabled = false;
        exportCsvButton.textContent = 'Export All to CSV';
    }
}


// ===================================================================
// === INITIALIZATION
// ===================================================================

// --- Main initialization function called by checkAuth ---
function initializePage() {
    initializeHomepageMode();
    loadSubmissions();
    loadApprovedMovies();

    // Add event listeners only if elements exist
    if (homepageModeToggle) {
        homepageModeToggle.addEventListener('change', handleHomepageToggleChange);
    }
    if (timestampContainer) {
        timestampContainer.textContent = `Page loaded: ${new Date().toLocaleString()}`;
    }
    if(exportCsvButton) {
        exportCsvButton.addEventListener('click', exportMoviesToCSV);
    }
    if (logoutButton) {
        logoutButton.addEventListener('click', () => {
            signOut(auth).catch((error) => console.error("Sign out error", error));
            // Auth state listener in checkAuth will handle redirect
        });
    }
}

// --- Start the process ---
document.addEventListener('DOMContentLoaded', () => {
    // Start the auth check first.
    // checkAuth will call initializePage() only if the user is an authorized admin.
    checkAuth();
});
// --- END ---

/* Build Timestamp: 11/6/2025, 12:51:00 PM MST */