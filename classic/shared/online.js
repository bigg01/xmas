// Online play for two-player games: lobby (quick match, private room code, invite link),
// Server-Sent Events for incoming messages and an ordered, batching send queue.
// The room creator (session.host) runs the game; the guest sends its input.
// Standalone (no Kit dependency) so every game can use it.
'use strict';

window.Online = (() => {
    const API = '/api/rooms';
    const NAME_KEY = 'chindliChase.name';
    const GONE_AFTER = 10000;     // ms the other player may be disconnected before the game ends

    const getName = () => { try { return JSON.parse(localStorage.getItem(NAME_KEY)) || ''; } catch { return ''; } };
    const setName = n => { try { localStorage.setItem(NAME_KEY, JSON.stringify(n)); } catch { /* private mode */ } };

    const css = `
    .onl-modal { position: fixed; inset: 0; z-index: 1000; display: none; align-items: center; justify-content: center;
        background: rgba(4, 8, 24, 0.78); backdrop-filter: blur(3px); padding: 16px; font-family: inherit; }
    .onl-modal.show { display: flex; }
    .onl-card { width: min(380px, 100%); background: linear-gradient(#13204a, #0a1230); color: #f4f8ff; border-radius: 18px;
        border: 2px solid rgba(255, 213, 79, 0.55); box-shadow: 0 10px 40px rgba(0,0,0,0.5); padding: 18px 18px 14px;
        display: flex; flex-direction: column; gap: 10px; text-align: center; }
    .onl-card h3 { margin: 0; font-size: 22px; color: #ffd54f; }
    .onl-card label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #b3e5fc; text-align: left; }
    .onl-card input { font: inherit; font-size: 17px; padding: 9px 12px; border-radius: 10px; border: 2px solid rgba(179,229,252,0.4);
        background: rgba(255,255,255,0.08); color: #fff; outline: none; min-width: 0; }
    .onl-card input:focus { border-color: #ffd54f; }
    .onl-btn { font: inherit; font-weight: 700; font-size: 16px; padding: 11px 14px; border-radius: 12px; border: none; cursor: pointer;
        background: rgba(179,229,252,0.16); color: #fff; }
    .onl-btn.primary { background: linear-gradient(#ffe082, #ffca28); color: #2a1a00; box-shadow: 0 3px 0 #c79100; }
    .onl-btn.ghost { background: none; color: #b3e5fc; font-weight: 600; font-size: 14px; padding: 6px; }
    .onl-btn:disabled { opacity: 0.5; cursor: default; }
    .onl-join { display: flex; gap: 8px; }
    .onl-join input { flex: 1; text-transform: uppercase; letter-spacing: 4px; text-align: center; }
    .onl-small { margin: -4px 0 0; font-size: 12px; color: #90a4c8; }
    .onl-or { font-size: 12px; color: #90a4c8; }
    .onl-code { font-size: 44px; font-weight: 700; letter-spacing: 10px; color: #ffd54f; margin: 2px 0; }
    .onl-status { margin: 0; font-size: 16px; }
    .onl-err { margin: 0; min-height: 1em; font-size: 14px; color: #ff8a80; }
    .onl-view { display: none; flex-direction: column; gap: 10px; }
    .onl-view.show { display: flex; }
    .onl-dots::after { content: ''; animation: onl-dots 1.2s steps(4) infinite; }
    @keyframes onl-dots { 0% { content: ''; } 25% { content: '.'; } 50% { content: '..'; } 75% { content: '...'; } }
    .onl-toast { position: fixed; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); transform: translateX(-50%);
        z-index: 1001; background: rgba(8,16,40,0.94); color: #fff; padding: 10px 18px; border-radius: 999px; font-size: 15px;
        border: 1px solid rgba(255,213,79,0.5); pointer-events: none; opacity: 0; transition: opacity .25s; max-width: 90vw; text-align: center; }
    .onl-toast.show { opacity: 1; }`;

    let modal, toastEl, toastTimer, current = null, opts = null;

    function build() {
        if (modal) return;
        const style = document.createElement('style');
        style.textContent = css;
        document.head.appendChild(style);
        modal = document.createElement('div');
        modal.className = 'onl-modal';
        modal.innerHTML = `
        <div class="onl-card" role="dialog" aria-label="Online spiele">
            <h3>🌐 Online spiele</h3>
            <div class="onl-view" data-v="menu">
                <label>Dii Name <input class="onl-name" maxlength="15" autocomplete="nickname" placeholder="Name"></label>
                <button class="onl-btn primary" data-a="quick">⚡ Schnell spiele</button>
                <p class="onl-small">Du wirsch mit öpperem verbunde, wo grad au wartet</p>
                <span class="onl-or">– oder mit Fründe –</span>
                <button class="onl-btn" data-a="create">🔑 Eigene Ruum mache</button>
                <div class="onl-join"><input class="onl-codein" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters"><button class="onl-btn" data-a="join">Biträte</button></div>
            </div>
            <div class="onl-view" data-v="wait">
                <p class="onl-status"></p>
                <div class="onl-code"></div>
                <p class="onl-small onl-codehint">Gib de Code dim Mitspieler – oder schick de Link:</p>
                <button class="onl-btn" data-a="share">🔗 Iiladigs-Link teile</button>
            </div>
            <p class="onl-err"></p>
            <button class="onl-btn ghost" data-a="cancel">Abbräche</button>
        </div>`;
        document.body.appendChild(modal);
        toastEl = document.createElement('div');
        toastEl.className = 'onl-toast';
        document.body.appendChild(toastEl);
        const q = s => modal.querySelector(s);
        q('.onl-name').value = getName();
        q('.onl-codein').addEventListener('keydown', e => { if (e.key === 'Enter') act('join'); });
        modal.addEventListener('click', e => {
            const b = e.target.closest('[data-a]');
            if (b) act(b.dataset.a);
        });
        // keep game keyboard handlers away while typing in the lobby
        for (const ev of ['keydown', 'keyup']) modal.addEventListener(ev, e => e.stopPropagation());
    }

    function view(v, status) {
        modal.querySelectorAll('.onl-view').forEach(el => el.classList.toggle('show', el.dataset.v === v));
        if (status !== undefined) modal.querySelector('.onl-status').innerHTML = status;
        modal.querySelector('.onl-err').textContent = '';
    }
    const error = t => { modal.querySelector('.onl-err').textContent = t; };
    const busy = on => modal.querySelectorAll('.onl-view[data-v="menu"] button').forEach(b => { b.disabled = on; });

    async function post(url, body) {
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
        if (!res.ok) throw Object.assign(new Error(res.statusText), { status: res.status });
        return res.status === 204 ? null : res.json();
    }

    async function act(a) {
        const name = modal.querySelector('.onl-name').value.trim();
        if (name) setName(name);
        if (a === 'cancel') { close(); return; }
        if (a === 'share') { share(); return; }
        busy(true);
        try {
            let seat;
            if (a === 'quick') {
                seat = await post(`${API}/match`, { game: opts.game, name });
            } else if (a === 'create') {
                seat = await post(API, { game: opts.game, name });
            } else if (a === 'join') {
                const code = modal.querySelector('.onl-codein').value.trim().toUpperCase();
                if (!/^[A-Z]{4}$/.test(code)) { error('De Code het 4 Buechstabe'); busy(false); return; }
                seat = await post(`${API}/${code}/join`, { name });
            }
            connect(seat, a === 'quick');
        } catch (e) {
            error(e.status === 404 ? 'De Ruum gits nöd (meh) 🤔' : e.status === 409 ? 'De Ruum isch scho voll' : 'Kei Verbindig zum Server ❄️');
        }
        busy(false);
    }

    function share() {
        if (!current) return;
        const url = `${location.origin}${location.pathname}#ruum=${current.code}`;
        const text = `Spiel mit mir ${opts.title || ''}! Code ${current.code}`;
        if (navigator.share) navigator.share({ title: opts.title, text, url }).catch(() => {});
        else navigator.clipboard?.writeText(url).then(() => toast('Link kopiert 📋'), () => toast(url, 6000));
    }

    function connect(seat, quick) {
        const s = createSession(seat);
        current = s;
        if (seat.player === 0) {
            view('wait', quick ? '<span class="onl-dots">Suech en Mitspieler</span>' : '<span class="onl-dots">Warte uf dini Mitspielerin oder din Mitspieler</span>');
            modal.querySelector('.onl-code').textContent = seat.code;
        } else {
            view('wait', '<span class="onl-dots">Verbinde</span>');
            modal.querySelector('.onl-code').textContent = seat.code;
        }
    }

    function createSession(seat) {
        const listeners = { msg: [], room: [], end: [] };
        let queue = [], inflight = false, goneTimer = null;
        const s = {
            code: seat.code, you: seat.player, host: seat.player === 0, names: ['', ''], other: '',
            started: false, active: true,
            on(type, fn) { listeners[type].push(fn); return s; },
            // key: a later message with the same key replaces a queued one (e.g. the newest game state)
            send(msg, key) {
                if (!s.active) return;
                if (key) {
                    const i = queue.findIndex(e => e.k === key);
                    if (i >= 0) { queue[i].m = msg; return; }
                }
                queue.push({ k: key, m: msg });
                flush();
            },
            leave() { end('left'); },
        };
        const base = `${API}/${seat.code}`, tok = `token=${encodeURIComponent(seat.token)}`;
        function flush() {
            if (inflight || !queue.length || !s.active) return;
            const batch = queue.map(e => e.m);
            queue = [];
            inflight = true;
            fetch(`${base}/send?${tok}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(batch) })
                .catch(() => {}).finally(() => { inflight = false; flush(); });
        }
        const es = new EventSource(`${base}/events?${tok}`);
        es.onmessage = e => {
            let m;
            try { m = JSON.parse(e.data); } catch { return; }
            if (m.type === 'msg') { for (const d of m.data) listeners.msg.forEach(fn => fn(d)); }
            else if (m.type === 'room') room(m);
            else if (m.type === 'closed') end('closed');
        };
        es.onerror = () => { if (es.readyState === EventSource.CLOSED) end('closed'); };
        function room(m) {
            s.names = m.names;
            s.other = m.names[1 - s.you] || 'Gägner';
            const both = m.joined[0] && m.joined[1] && m.online[0] && m.online[1];
            if (both && !s.started) {
                s.started = true;
                hideModal();
                toast(`🌐 Verbunde mit ${s.other}`);
                opts.onStart && opts.onStart(s);
            }
            if (s.started) {
                const otherOnline = m.online[1 - s.you];
                if (!otherOnline && !goneTimer) {
                    toast(`📡 ${s.other} isch nüme verbunde…`, GONE_AFTER);
                    goneTimer = setTimeout(() => end('gone'), GONE_AFTER);
                } else if (otherOnline && goneTimer) {
                    clearTimeout(goneTimer);
                    goneTimer = null;
                    toast(`✅ ${s.other} isch wieder da`);
                }
            }
            listeners.room.forEach(fn => fn(m));
        }
        function end(reason) {
            if (!s.active) return;
            s.active = false;
            clearTimeout(goneTimer);
            es.close();
            if (reason !== 'closed') navigator.sendBeacon ? navigator.sendBeacon(`${base}/leave?${tok}`) : fetch(`${base}/leave?${tok}`, { method: 'POST', keepalive: true }).catch(() => {});
            if (current === s) current = null;
            if (s.started && reason !== 'left') toast(reason === 'gone' ? `${s.other} isch gange 👋` : 'S Online-Spiel isch fertig 👋', 3500);
            listeners.end.forEach(fn => fn(reason));
            if (s.started) opts.onEnd && opts.onEnd(reason);
            else if (modal.classList.contains('show') && reason !== 'left') { view('menu'); error('Verbindig verlore – probier no mal'); }
        }
        return s;
    }

    function hideModal() { modal.classList.remove('show'); }

    function close() {
        if (current && !current.started) current.leave();
        hideModal();
        opts && opts.onCancel && opts.onCancel();
    }

    // Opens the lobby. options: { game, title, onStart(session), onEnd(reason), onCancel() }
    function open(options, joinCode) {
        build();
        opts = options;
        if (current) current.leave();
        modal.querySelector('.onl-name').value = getName();
        view('menu');
        modal.classList.add('show');
        if (joinCode) {
            modal.querySelector('.onl-codein').value = joinCode;
            act('join');
        }
    }

    // Opens the lobby and joins at once when the page was opened with an invite link (#ruum=CODE).
    function autoJoin(options) {
        const m = location.hash.match(/ruum=([A-Za-z]{4})/);
        if (!m) return false;
        history.replaceState(null, '', location.pathname + location.search);
        open(options, m[1].toUpperCase());
        return true;
    }

    function toast(text, ms = 2200) {
        build();
        toastEl.textContent = text;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
    }

    addEventListener('pagehide', () => { if (current) current.leave(); });

    return { open, autoJoin, toast, get session() { return current; } };
})();
