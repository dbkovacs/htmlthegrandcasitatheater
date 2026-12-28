/* /content-icons.js */
// Small "why it's rated this way" icons. Each is a 24x24 white glyph on a colored tile,
// drawn simply so it stays readable at about 18px. Keys match the server's contentFlags().

const W = '#fff';
export const CONTENT_ICONS = {
    violence: {
        label: 'Violence', color: '#b91c1c',
        svg: `<g stroke="${W}" stroke-linecap="round"><path d="M4 4l11.5 11.5M20 4L8.5 15.5" stroke-width="2.4"/><path d="M13 18.5l5.5-5.5M5.5 13l5.5 5.5" stroke-width="2.6"/><path d="M16.8 16.8l3 3M7.2 16.8l-3 3" stroke-width="3.2"/></g>`,
    },
    peril: {
        label: 'Peril & danger', color: '#c2410c',
        svg: `<path d="M12 3.2L21.5 20H2.5Z" fill="none" stroke="${W}" stroke-width="2.3" stroke-linejoin="round"/><path d="M12 9.5v5" stroke="${W}" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="17.4" r="1.4" fill="${W}"/>`,
    },
    language: {
        label: 'Strong language', color: '#6d28d9',
        svg: `<path d="M3.5 4.5h17v11H11l-4.5 4v-4h-3z" fill="none" stroke="${W}" stroke-width="2.2" stroke-linejoin="round"/><g stroke="${W}" stroke-width="2" stroke-linecap="round"><path d="M12 6.8v6.4"/><path d="M9.2 8.4l5.6 3.2"/><path d="M14.8 8.4l-5.6 3.2"/></g>`,
    },
    nudity: {
        label: 'Nudity', color: '#be185d',
        svg: `<circle cx="12" cy="6" r="3.2" fill="${W}"/><path d="M5 21v-4.5C5 12.5 8 10.5 12 10.5s7 2 7 6V21z" fill="${W}"/><rect x="4" y="13.2" width="16" height="3.6" rx="1" fill="#be185d" stroke="${W}" stroke-width="1"/>`,
    },
    sexual: {
        label: 'Sexual content', color: '#db2777',
        svg: `<path d="M12 20.5S3.5 15.3 3.5 9.2A4.4 4.4 0 0 1 12 6.6a4.4 4.4 0 0 1 8.5 2.6c0 6.1-8.5 11.3-8.5 11.3z" fill="${W}"/>`,
    },
    alcohol: {
        label: 'Alcohol & drinking', color: '#b45309',
        svg: `<path d="M4 4h16l-8 8.5z" fill="${W}"/><path d="M12 12v7.5M7.5 20.5h9" stroke="${W}" stroke-width="2.4" stroke-linecap="round"/>`,
    },
    substance: {
        label: 'Drug use', color: '#15803d',
        svg: `<g transform="rotate(-45 12 12)"><rect x="3.5" y="8.3" width="17" height="7.4" rx="3.7" fill="none" stroke="${W}" stroke-width="2.2"/><path d="M7.2 8.3h4.8v7.4H7.2a3.7 3.7 0 0 1 0-7.4z" fill="${W}"/></g>`,
    },
    gore: {
        label: 'Blood & gore', color: '#7f1d1d',
        svg: `<path d="M12 2.8c3.2 4.6 6.4 8.2 6.4 11.4a6.4 6.4 0 0 1-12.8 0c0-3.2 3.2-6.8 6.4-11.4z" fill="${W}"/><path d="M9 14.5a3 3 0 0 0 2.4 3" fill="none" stroke="#7f1d1d" stroke-width="1.6" stroke-linecap="round"/>`,
    },
    horror: {
        label: 'Horror & scares', color: '#4c1d95',
        svg: `<path d="M5.5 21V10.5a6.5 6.5 0 0 1 13 0V21l-2.2-1.7-2.1 1.7-2.2-1.7-2.2 1.7-2.1-1.7z" fill="${W}"/><circle cx="9.6" cy="10.8" r="1.5" fill="#4c1d95"/><circle cx="14.4" cy="10.8" r="1.5" fill="#4c1d95"/>`,
    },
    smoking: {
        label: 'Smoking', color: '#57534e',
        svg: `<rect x="2.5" y="14.5" width="14.5" height="4.5" rx="1" fill="${W}"/><rect x="17" y="14.5" width="4.5" height="4.5" rx="1" fill="#fb923c"/><path d="M15 12c0-2 2.5-2 2.5-4.2S15 5.6 15 3.5" fill="none" stroke="${W}" stroke-width="1.9" stroke-linecap="round"/>`,
    },
    crude: {
        label: 'Crude humor', color: '#a16207',
        svg: `<circle cx="12" cy="12" r="8.6" fill="none" stroke="${W}" stroke-width="2.2"/><circle cx="9" cy="9.8" r="1.4" fill="${W}"/><circle cx="15" cy="9.8" r="1.4" fill="${W}"/><path d="M7.8 13.8h8.4" stroke="${W}" stroke-width="2" stroke-linecap="round"/><path d="M10.6 13.8v2.6a1.6 1.6 0 0 0 3.2 0v-2.6z" fill="${W}"/>`,
    },
    mature: {
        label: 'Mature themes', color: '#1e40af',
        svg: `<rect x="5.5" y="10.5" width="13" height="10" rx="1.8" fill="${W}"/><path d="M8.4 10.5V8a3.6 3.6 0 0 1 7.2 0v2.5" fill="none" stroke="${W}" stroke-width="2.4"/><circle cx="12" cy="15.2" r="1.5" fill="#1e40af"/>`,
    },
};

// Older suggestions saved a text label instead of a key.
const LEGACY = {
    'Sex & nudity': ['sexual', 'nudity'], 'Sexual violence': ['mature'], 'Strong violence or gore': ['violence', 'gore'],
    'Drug use': ['substance'], 'Strong language': ['language'], 'Suicide or self-harm': ['mature'],
};
export function normalizeFlags(flags) {
    const out = [];
    for (const f of flags || []) {
        for (const k of (CONTENT_ICONS[f] ? [f] : (LEGACY[f] || []))) if (!out.includes(k)) out.push(k);
    }
    return Object.keys(CONTENT_ICONS).filter(k => out.includes(k));   // fixed display order
}
export const flagLabels = (flags) => normalizeFlags(flags).map(k => CONTENT_ICONS[k].label);

// Turn the MPA's official wording ("Rated R for strong sexual content, graphic nudity, drug use and
// language throughout") into icon keys. Pasted by the admin from filmratings.com or IMDb's Parents Guide.
const REASON_RULES = [
    ['sexual', /\b(sexual(?!\s+(assault|violence|abuse))|sex\b|sexuality|sensuality|suggestive|innuendo|erotic)/i],
    ['nudity', /\b(nudity|nude|naked)/i],
    ['language', /\b(language|profanity|swearing|expletives?)\b/i],
    ['substance', /\b(drugs?|drug use|drug content|drug material|substance)/i],
    ['alcohol', /\b(alcohol|drinking|drunk)/i],
    ['smoking', /\b(smoking|tobacco)/i],
    ['gore', /\b(gore|gory|bloody|blood|grisly|gruesome|grotesque)/i],
    ['violence', /\b(violence|violent|combat|battle sequences|fighting)/i],
    ['peril', /\b(peril|action|danger|intense sequences|scary action)/i],
    ['horror', /\b(terror|horror|frightening|scary|creepy|disturbing images|menace)/i],
    ['crude', /\b(rude|crude|gross|toilet|bodily)\b/i],
    ['mature', /\b(thematic|mature|suicide|self-harm|sexual assault|sexual violence|abuse|disturbing (content|material|themes)|grief|death)/i],
];
export function flagsFromReason(text) {
    const t = String(text || '');
    return normalizeFlags(REASON_RULES.filter(([, re]) => re.test(t)).map(([k]) => k));
}

export function contentIcon(key, size = 18) {
    const ic = CONTENT_ICONS[key];
    if (!ic) return '';
    return `<span class="inline-flex items-center justify-center rounded-[4px] flex-shrink-0" style="width:${size}px;height:${size}px;background:${ic.color};box-shadow:0 0 0 1px rgba(255,255,255,.35)" title="${ic.label}" aria-label="${ic.label}" role="img"><svg viewBox="0 0 24 24" width="${Math.round(size * 0.82)}" height="${Math.round(size * 0.82)}" aria-hidden="true">${ic.svg}</svg></span>`;
}

/* Build Timestamp: 12/28/2026, 1:40:00 PM MST */
