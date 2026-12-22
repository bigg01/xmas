// Shared helpers for the Christmas mini-games: storage, synthesized sounds, overlays, HUD.
'use strict';

const Kit = (() => {
    const $ = id => document.getElementById(id);
    // Real visible height for #app: older mobile browsers lack 100dvh, and there 100vh hides the
    // bottom of the page (the touch buttons) under the browser toolbar.
    const setAppHeight = () => document.documentElement.style.setProperty('--app-h', `${window.innerHeight}px`);
    setAppHeight();
    addEventListener('resize', setAppHeight);
    addEventListener('orientationchange', () => setTimeout(setAppHeight, 250));
    const store = {
        get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
    };
    const fmt = n => Number(n).toLocaleString('de-CH');
    const rand = (a, b) => a + Math.random() * (b - a);
    const vibrate = ms => { if (navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ } };

    const Sound = {
        ctx: null,
        muted: store.get('xmasGames.muted', store.get('chindliChase.muted', false)),
        unlock() {
            if (!this.ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return;
                this.ctx = new AC();
            }
            if (this.ctx.state === 'suspended') this.ctx.resume();
        },
        note(freq, start = 0, dur = 0.15, vol = 0.12, type = 'sine', slideTo) {
            if (this.muted || !this.ctx) return;
            const t = this.ctx.currentTime + start;
            const o = this.ctx.createOscillator(), g = this.ctx.createGain();
            o.type = type;
            o.frequency.setValueAtTime(freq, t);
            if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.connect(g).connect(this.ctx.destination);
            o.start(t);
            o.stop(t + dur + 0.02);
        },
        bell(f, start = 0, dur = 0.3, vol = 0.12) {
            this.note(f, start, dur, vol);
            this.note(f * 2.01, start, dur * 0.6, vol * 0.3);
        },
        noise(dur = 0.3, vol = 0.2, cutoff = 1500) {
            if (this.muted || !this.ctx) return;
            const rate = this.ctx.sampleRate;
            const buf = this.ctx.createBuffer(1, Math.floor(rate * dur), rate);
            const d = buf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
            const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
            f.type = 'lowpass';
            f.frequency.value = cutoff;
            g.gain.value = vol;
            src.buffer = buf;
            src.connect(f).connect(g).connect(this.ctx.destination);
            src.start();
        },
        chime(steps = [1046.5, 1318.5, 1568]) { steps.forEach((f, i) => this.bell(f, i * 0.08, 0.3, 0.1)); },
        sad() { [523.25, 466.16, 392, 349.23].forEach((f, i) => this.note(f, i * 0.16, 0.25, 0.1, 'triangle')); },
        // "Jingle Bells" (traditional, public domain) – opening phrase
        jingle() {
            const E = 659.25, G = 783.99, C = 523.25, D = 587.33;
            let t = 0;
            for (const [f, d] of [[E, .15], [E, .15], [E, .3], [E, .15], [E, .15], [E, .3], [E, .15], [G, .15], [C, .2], [D, .1], [E, .45]]) {
                this.bell(f, t, d + 0.15);
                t += d;
            }
        },
        toggle() {
            this.muted = !this.muted;
            store.set('xmasGames.muted', this.muted);
            Kit.updateMute();
        },
    };

    function updateMute() {
        const b = $('muteBtn');
        if (b) b.textContent = Sound.muted ? '🔇' : '🔊';
    }

    // Show exactly one overlay (or none) out of all .overlay sections on the page
    function showOverlay(el) {
        document.querySelectorAll('.overlay').forEach(o => o.classList.toggle('show', o === el));
    }

    // Common wiring: mute button, M key, unlock audio on first interaction
    function init() {
        updateMute();
        const b = $('muteBtn');
        if (b) b.addEventListener('click', () => { Sound.unlock(); Sound.toggle(); });
        document.addEventListener('keydown', e => { if ((e.key === 'm' || e.key === 'M') && e.target.tagName !== 'INPUT') Sound.toggle(); });
        document.addEventListener('pointerdown', () => Sound.unlock(), { once: true });
        const m = location.pathname.match(/\/classic\/([^/]+)\//);
        if (m) { Scores.played(m[1]); presence(m[1]); }
    }

    // Check in with the backend every 30 s so the hub can show who is online (in memory there, no names)
    function presence(game) {
        let id;
        try { id = sessionStorage.getItem('presence.id'); } catch { /* private mode */ }
        if (!id) { id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); try { sessionStorage.setItem('presence.id', id); } catch { /* ignore */ } }
        const url = `/api/presence?id=${id}&game=${encodeURIComponent(game)}`;
        const ping = () => { if (!document.hidden) fetch(url, { method: 'POST', keepalive: true }).catch(() => {}); };
        const leave = () => { try { navigator.sendBeacon(url + '&leave=1'); } catch { /* ignore */ } };
        ping();
        setInterval(ping, 30000);
        document.addEventListener('visibilitychange', () => (document.hidden ? leave() : ping()));
        addEventListener('pagehide', leave);
    }

    // Fit a canvas with a fixed virtual size into the stage, crisp on HiDPI. Returns the scale.
    function fitCanvas(canvas, stage, w, h, margin = 20) {
        const r = stage.getBoundingClientRect();
        const scale = Math.max(0.3, Math.min((r.width - margin) / w, (r.height - margin) / h));
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        canvas.style.width = Math.round(w * scale) + 'px';
        canvas.style.height = Math.round(h * scale) + 'px';
        canvas.width = Math.round(w * scale * dpr);
        canvas.height = Math.round(h * scale * dpr);
        return { scale, dpr, k: scale * dpr };
    }

    const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

    // Hold-to-press on-screen buttons: <button class="ctl" data-key="left"> sets input.left while held.
    function bindControls(input, onPress) {
        if (isTouch()) document.body.classList.add('touch');
        document.querySelectorAll('[data-key]').forEach(btn => {
            const key = btn.dataset.key;
            const set = (on, e) => {
                e.preventDefault();
                btn.classList.toggle('on', on);
                if (btn._held === on) return;
                btn._held = on;
                input[key] = on;
                if (on && onPress) onPress(key);
            };
            btn.addEventListener('pointerdown', e => { Sound.unlock(); btn.setPointerCapture?.(e.pointerId); set(true, e); });
            for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, e => set(false, e));
            btn.addEventListener('contextmenu', e => e.preventDefault());
        });
    }

    // Leaderboard wording: Swiss German by default, <html lang="de"> or "en" pages get their own
    const SCORE_TEXT = {
        gsw: { title: '🏆 Bestenliste', loading: 'Lade…', offline: '❄️ D Bestenliste isch grad iigschneit', empty: 'No leer – bis du de Erscht!',
            cheer: (s, u) => `🎉 ${s} ${u} – das langet für d Bestenliste!`, name: 'Din Name', enter: 'Iitrage', unit: 'Pünkt' },
        de: { title: '🏆 Bestenliste', loading: 'Lade…', offline: '❄️ Die Bestenliste ist gerade eingeschneit', empty: 'Noch leer – sei die oder der Erste!',
            cheer: (s, u) => `🎉 ${s} ${u} – das reicht für die Bestenliste!`, name: 'Dein Name', enter: 'Eintragen', unit: 'Punkte' },
        en: { title: '🏆 Leaderboard', loading: 'Loading…', offline: '❄️ The leaderboard is snowed in right now', empty: 'Still empty – be the first!',
            cheer: (s, u) => `🎉 ${s} ${u} – that makes the leaderboard!`, name: 'Your name', enter: 'Submit', unit: 'points' },
    };
    const scoreText = () => SCORE_TEXT[document.documentElement.lang] || SCORE_TEXT.gsw;

    // Global per-game leaderboard (Go backend, same origin /api)
    const Scores = {
        base: '/api',
        name: () => store.get('chindliChase.name', ''),
        async req(path, opts = {}) {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 4000);
            try {
                const res = await fetch(this.base + path, { ...opts, signal: ctrl.signal });
                if (!res.ok) throw new Error(res.status);
                return await res.json();
            } finally { clearTimeout(t); }
        },
        async top(game) {
            try { return (await this.req(`/scores?game=${encodeURIComponent(game)}`)).rankings || []; } catch { return null; }
        },
        async submit(game, name, score, level = 0) {
            try {
                return (await this.req(`/scores?game=${encodeURIComponent(game)}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name, score: Math.round(score), level: Math.round(level) }),
                })).rankings || [];
            } catch { return null; }
        },
        // count one play per game and browser session (the hub sorts its tiles by plays)
        played(game) {
            const k = 'played.' + game;
            try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch { /* private mode */ }
            fetch(`${this.base}/plays?game=${encodeURIComponent(game)}`, { method: 'POST', keepalive: true }).catch(() => {});
        },
        qualifies: (list, score) => score > 0 && (list.length < 10 || score > list[list.length - 1].score),

        // Render the board into `el` and, if the score makes the top 10, a name form to enter it.
        async show(el, game, score, level = 0, unit) {
            const L = scoreText();
            unit = unit || L.unit;
            const token = (el._token = (el._token || 0) + 1);
            const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
            el.textContent = '';
            el.classList.add('scores');
            el.appendChild(h('h3', '', L.title));
            const ol = h('ol');
            el.appendChild(ol);
            ol.appendChild(h('li', 'muted', L.loading));
            const draw = (list, mine) => {
                ol.textContent = '';
                if (!list) { ol.appendChild(h('li', 'muted', L.offline)); return; }
                if (!list.length) { ol.appendChild(h('li', 'muted', L.empty)); return; }
                let marked = false;
                list.forEach((r, i) => {
                    const li = h('li', !marked && mine && r.name === mine.name && r.score === mine.score ? 'me' : '');
                    if (li.className) marked = true;
                    li.appendChild(h('span', 'rank', ['🥇', '🥈', '🥉'][i] || `${i + 1}.`));
                    li.appendChild(h('span', 'who', r.name));
                    li.appendChild(h('span', 'pts', fmt(r.score)));
                    ol.appendChild(li);
                });
            };
            const list = await this.top(game);
            if (token !== el._token) return;
            draw(list);
            if (!list || !this.qualifies(list, score)) return;
            const form = h('form', 'enter');
            form.appendChild(h('div', 'cheer', L.cheer(fmt(score), unit)));
            const input = h('input');
            Object.assign(input, { type: 'text', maxLength: 15, placeholder: L.name, value: this.name(), autocomplete: 'nickname', enterKeyHint: 'done' });
            const btn = h('button', 'btn small', L.enter);
            btn.type = 'submit';
            const row = h('div', 'enter-row');
            row.append(input, btn);
            form.appendChild(row);
            el.insertBefore(form, ol);
            // keep the games' keyboard shortcuts away while typing the name
            for (const ev of ['keydown', 'keyup']) form.addEventListener(ev, e => e.stopPropagation());
            form.addEventListener('submit', async e => {
                e.preventDefault();
                const name = input.value.trim().slice(0, 15);
                if (!name) { input.focus(); return; }
                btn.disabled = true;
                store.set('chindliChase.name', name);
                const res = await this.submit(game, name, score, level);
                if (token !== el._token) return;
                form.remove();
                draw(res, { name, score: Math.round(score) });
                if (res) Sound.chime();
            });
        },
    };

    return { $, store, fmt, rand, vibrate, Sound, showOverlay, updateMute, init, presence, fitCanvas, isTouch, Scores, bindControls };
})();
