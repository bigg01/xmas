// Shared helpers for the Christmas mini-games: storage, synthesized sounds, overlays, HUD.
'use strict';

const Kit = (() => {
    const $ = id => document.getElementById(id);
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

    return { $, store, fmt, rand, vibrate, Sound, showOverlay, updateMute, init, fitCanvas, isTouch };
})();
