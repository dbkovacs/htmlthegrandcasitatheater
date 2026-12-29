/* /ai.js */
// "How this site was built" page: a family phone check, then the story of the build.
// The phone is checked by the database rules (members/{deviceId}), the same check picks use.
import { db, auth } from './firebase-config.js';
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { signInAnonymously } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { openAccessRequest, cleanPhone } from './access-request.js';

// What David asked (simplified) and what Claude did.
const STEPS = [
    ['Check out casitatheater.com on Vercel and tell me how useful it is.',
     'Looked through every page and summarized what each one does and how well it works.', ['Vercel']],
    ["We're starting movie night again. Find those pages and advise.",
     'Found the invitation, sign-up, reservation and admin pages, and laid out what to fix before restarting.', []],
    ['Suggest improvements: survey the family for the best nights, let them vote on movies, show which of our streaming services have a movie. Buying is OK too.',
     'Proposed a night survey, family voting, and a movie lookup that shows where each movie streams, rents or sells.', []],
    ['Check my home NocoDB for my paid streaming services. On the survey, have people pick every night they can make and one favorite.',
     'Read the subscriptions list (Netflix, Prime Video, Disney+, Hulu, Apple TV+, Paramount+, Peacock) and designed the "all nights plus a favorite" survey, which finds more matches.', ['NocoDB']],
    ['Take me to where I paste the movie-data key, and fill in the TMDB form.',
     'Walked David through signing up for a TMDB developer key and saved it as a secret setting on Vercel.', ['TMDB', 'Vercel']],
    ['Build the survey and the movie lookup, and test them on a preview.',
     'Built the survey page, a survey-results page for David, and three small server programs for movie search, details and "on our services", then tested them on a private preview copy.', ['Firebase', 'TMDB', 'Vercel']],
    ["If a phone number isn't on the family list, let them try again or ask to be added with their number, family name, and what kind of car Gigi drives. Do that everywhere phones are checked.",
     'Built one shared pop-up used on the survey, Santa sign-up and voting, plus a "Requests to Join" list on David\'s page with an Add button.', ['Firebase']],
    ['Searching should happen right on the browse page. Add buttons for this year and the two before.',
     'Added search-in-place, year buttons and a newest-releases view to the browse page.', ['TMDB']],
    ["Show ratings and the reasons, so a grandkid doesn't pick a highly sexual movie for grandmom.",
     'Added official US rating badges, heads-ups built from TMDB content keywords, links to the Parents Guide, and a Family-friendly filter.', ['TMDB', 'IMDb']],
    ['Put a "watched" banner on movies we already picked.',
     'Added WATCHED and COMING UP banners by matching past movie nights to movies, even when old titles were typed differently.', []],
    ['Add a "suggested" banner and a Suggested button so people can vote.',
     'Added SUGGESTED banners and a Suggested view with voting.', []],
    ['Make it live and test every path with a test number.',
     'Published to casitatheater.com and tested the survey, search, voting, join requests and filters end to end.', ['GitHub', 'Vercel']],
    ['Weeknights only. Open the site on the survey. After answering, go straight to picking movies. Tell me when someone asks to be added.',
     'Removed Saturday and Sunday, made the site open on the survey, sent people from the survey to the movies, and set up an hourly check that alerts David\'s phone about new join requests from 8 am to 9 pm.', ['Claude', 'Vercel']],
    ['Explain movie nights on the survey: doors at 5:30, movie at 6:30, suggest up to 5, then watch for the invitation.',
     'Added a "How it works" introduction to the survey.', []],
    ["Decline doesn't work on my admin page. Let people pick up to 5 movies and take back their own.",
     'Fixed Decline (a pop-up was being silently blocked, so it became a two-tap button), added the limit of 5, and a Remove button for your own suggestions.', ['Firebase']],
    ['My email address may be exposed. Swap it for my throwaway one, and add rating icons.',
     'Removed every email address from the site\'s code. The database now decides who is an admin.', ['Firebase']],
    ["Don't show or allow movies that can't be streamed.",
     'Search and browse now hide anything you can\'t stream, rent or buy, and suggestions check again before saving.', ['TMDB', 'JustWatch']],
    ['The icons should explain why a movie is rated the way it is, and stay small.',
     'Drew twelve small icons (violence, peril, language, nudity, sexual content, alcohol, drugs, gore, horror, smoking, crude humor, mature themes) that sit beside the Parents Guide link.', []],
    ["How come we can't have the official reasons? ... Yes, add a box for them.",
     'Explained that TMDB doesn\'t carry the official wording, then added an "Official MPA reason" box for David. Its words show on every card, with matching icons picked automatically.', ['IMDb', 'FilmRatings.com']],
    ["Retire the sign-up page. The flow is: survey, pick up to 5, then I choose the movie and night. Show first names on suggestions, and ask for a name when they tap Suggest.",
     'Made suggesting one tap on the browse page ("Suggest This", or "Pick This Too" to add your name), asked for a first name once, put names on the SUGGESTED banners, and added Theater Temp to David\'s approval card.', ['Firebase']],
    ['Build a page telling visitors how this site was built.',
     'Built this page, behind the family phone check, and linked it from the footer of every page.', []],
    ["Add a quick list at the top for people who won't read the whole page.",
     'Added the "At a Glance" list you see at the top.', []],
];

// Counted from the site's code history for the movie-night relaunch (Dec 27-29, 2026).
const FACTS = {
    messages: 31,        // everything David typed, including short replies like "yes"
    updates: 19,         // saved and published changes (GitHub commits)
    linesAdded: '2,300', // lines of code added
    newFiles: 20,        // 4 pages, 11 scripts, 5 server programs
    pages: 4, scripts: 11, serverPrograms: 5,
    ruleSections: 6,     // new database security rule sections
    icons: 12,           // rating-reason icons
    footerPages: 15,     // pages with the link to this one
};

const esc = (s) => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderGlance() {
    const services = document.querySelectorAll('#services > .card').length;
    const devices = document.querySelectorAll('#devices > .card').length;
    const f = FACTS;
    const items = [
        `<strong>${f.messages}</strong> messages from David, boiled down to <strong>${STEPS.length}</strong> main requests below`,
        `<strong>3</strong> days of work, December 27&ndash;29, 2026`,
        `<strong>${f.updates}</strong> published updates, about <strong>${f.linesAdded}</strong> lines of code added`,
        `<strong>${f.newFiles}</strong> new pieces of code: ${f.pages} pages, ${f.scripts} scripts, ${f.serverPrograms} small server programs`,
        `<strong>${f.ruleSections}</strong> new database security rules (all about checking the family phone list)`,
        `<strong>${services}</strong> outside services (hosting, database, movie data and more)`,
        `<strong>${devices}</strong> devices and connections (David's PC, phone and home server, plus Claude's workspace)`,
        `<strong>${f.icons}</strong> small icons explaining movie ratings`,
        `<strong>1</strong> AI assistant (Claude) writing the code, with David making every call`,
    ];
    document.getElementById('glance').innerHTML = items.map(i => `<li>${i}</li>`).join('');
}

function render() {
    renderGlance();
    document.getElementById('steps').innerHTML = STEPS.map(([ask, did, tags], i) => `
        <div class="card step">
            <div class="step-num">${i + 1}</div>
            <div>
                <p class="ask">&ldquo;${esc(ask)}&rdquo;</p>
                <p class="did mt-2"><span class="text-brand-gold font-semibold">Claude:</span> ${esc(did)}</p>
                ${tags.length ? `<p class="mt-2">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</p>` : ''}
            </div>
        </div>`).join('');
    document.getElementById('gate').classList.add('hidden');
    document.getElementById('ai-content').classList.remove('hidden');
}

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '""'); } catch { return ''; } };
const msg = document.getElementById('gate-msg');
const input = document.getElementById('gate-phone');
const btn = document.getElementById('gate-ok');

async function check(phone, { quiet = false } = {}) {
    btn.disabled = true;
    if (!quiet) { msg.className = 'text-sm text-center min-h-[1.25rem] text-gray-400'; msg.textContent = 'Checking...'; }
    try {
        await auth.authStateReady?.();   // let a returning visitor's sign-in load first
        if (!auth.currentUser) await signInAnonymously(auth);
        const ref = doc(db, 'members', auth.currentUser.uid);
        const existing = await getDoc(ref).catch(() => null);
        if (existing && existing.exists() && (!phone || existing.data().phone === phone)) return render();
        if (!phone) { msg.textContent = ''; return; }
        await setDoc(ref, { phone, firstName: read('casita.firstName') || 'Family', updatedAt: serverTimestamp() });
        try { localStorage.setItem('casita.familyPhone', JSON.stringify(phone)); } catch { /* ignore */ }
        render();
    } catch (err) {
        console.error(err);
        if (err.code === 'permission-denied') {
            msg.className = 'text-sm text-center min-h-[1.25rem] text-red-400';
            msg.textContent = "That number isn't on the family list.";
            if (!quiet) openAccessRequest({ phone, onTryAgain: () => { input.focus(); input.select(); } });
        } else if (!quiet) {
            msg.className = 'text-sm text-center min-h-[1.25rem] text-red-400';
            msg.textContent = 'Could not check right now. Please try again.';
        } else { msg.textContent = ''; }
    } finally { btn.disabled = false; }
}

btn.addEventListener('click', () => {
    const p = cleanPhone(input.value);
    if (p.length !== 10) { msg.className = 'text-sm text-center min-h-[1.25rem] text-red-400'; msg.textContent = 'Please enter a 10-digit phone number.'; return; }
    check(p);
});
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') btn.click(); });

// Already checked on this device (from the survey or picking movies)? Skip the question.
check(read('casita.familyPhone') || '', { quiet: true });

/* Build Timestamp: 12/29/2026, 8:40:00 AM MST */
