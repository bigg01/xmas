// Service worker: makes the games installable and playable offline.
// Pages, scripts and styles are network-first (so new versions show up at once) with the cache as offline fallback.
// The leaderboard API is never cached. The Docker build stamps VERSION below.
const VERSION = 'dev';
const CACHE = `wiehnachtsspiel-${VERSION}`;
const FONT_CACHE = 'wiehnachtsspiel-fonts';

const GAMES = [
    'chlaetter-chindli', 'grittibaenz-huepfer', 'iispalast', 'guetzli-memory', 'schlittelbahn',
    'chugle-match', 'schneeballwurf', 'schneeballschlacht', 'schlittespur', 'guetzli-rally',
    'schneeball-pingpong', 'guetzli-tictactoe', 'chlaus-chlapf', 'wiehnachts-muehli', 'gimpeli-jagd',
    'wiehnachts-woertli', 'bob-rennen', 'wiehnachts-solitaer', 'paeckli-pack', 'staerne-schlitte', 'galaxie-post', 'superhelde-quiz', 'wiehnachts-million', 'it-million', 'ki-million', 'auto-million', 'business-english', 'film-million', 'wiehnachts-suechbild', 'luchswiese-million', 'wichtel-waeg', 'gschaenkli-schiebe', 'logik-test', 'musik-million', 'physik-million', 'formel1-million', 'zueri-million', 'marken-million', 'tier-raetsel', 'sudoku', 'wichtel-suechi', 'wiehnachts-puzzle', 'raetsel-chischte', 'bud-spencer-million', 'staerne-rad', 'star-wars-million', 'serien-million', 'rock-million', 'schiffli-versaenke', 'schneeball-flipper', 'wiehnachts-dame', 'silvesterlauf', 'gschaenkli-turm', 'gloeggli-konzert',
];
const PRECACHE = [
    '/', '/bestenliste/', '/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png',
    '/guetzli-jagd/', '/guetzli-jagd/game.js',
    '/classic/shared/kit.js', '/classic/shared/online.js', '/classic/shared/games.css', '/classic/shared/scores.css', '/classic/shared/quiz-ladder.js', '/classic/shared/quiz-ladder.css',
    ...GAMES.flatMap(g => [`/classic/${g}/`, `/classic/${g}/game.js`]),
];

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        // one missing file must not break the install
        await Promise.all(PRECACHE.map(url => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        for (const key of await caches.keys()) if (key !== CACHE && key !== FONT_CACHE) await caches.delete(key);
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    // Google Fonts: cache first
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
        event.respondWith((async () => {
            const cache = await caches.open(FONT_CACHE);
            const hit = await cache.match(req);
            if (hit) return hit;
            try {
                const res = await fetch(req);
                if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
                return res;
            } catch {
                return new Response('', { status: 504 });
            }
        })());
        return;
    }
    if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;

    event.respondWith((async () => {
        const cache = await caches.open(CACHE);
        try {
            const res = await fetch(req);
            if (res.ok) cache.put(req, res.clone());
            return res;
        } catch {
            // offline: exact match, then the same file without ?v=..., then the hub for page loads
            return (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }))
                || (req.mode === 'navigate' ? await cache.match('/') : undefined)
                || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
        }
    })());
});
