// Wiehnachts-Puzzle – a jigsaw with tab-and-blank pieces. Pictures are painted on canvas (or the player's own photo).
// Pieces snap to neighbours (groups move together) and to their place on the board.
'use strict';

(() => {
    const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
    const GAME = 'wiehnachts-puzzle';
    const BW = 600, BH = 400, RES = 2;
    const SIZES = [{ c: 4, r: 3, name: 'Liecht' }, { c: 6, r: 4, name: 'Mittel' }, { c: 8, r: 6, name: 'Schwer' }, { c: 12, r: 8, name: 'Profi' }];

    function rng(seed) {
        return () => {
            seed = (seed + 0x6D2B79F5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // ---------- pictures ----------
    function star(c, x, y, R, k = 0.45) {
        c.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? R * k : R; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
        c.closePath(); c.fill();
    }
    function tree(c, x, y, h, col = '#1b5e20', r = Math.random, lights = true) {
        c.fillStyle = '#5d4037'; c.fillRect(x - h * 0.05, y - h * 0.12, h * 0.1, h * 0.12);
        for (let t = 0; t < 4; t++) {
            const w = h * (0.42 - t * 0.08), top = y - h * (0.32 + t * 0.2), bot = y - h * (0.1 + t * 0.2);
            c.fillStyle = col; c.beginPath(); c.moveTo(x - w, bot); c.lineTo(x, top - h * 0.12); c.lineTo(x + w, bot); c.fill();
            c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.moveTo(x - w, bot); c.quadraticCurveTo(x, bot - h * 0.05, x + w, bot); c.lineTo(x + w * 0.8, bot - h * 0.02); c.quadraticCurveTo(x, bot - h * 0.08, x - w * 0.8, bot - h * 0.02); c.fill();
            if (lights) for (let b = 0; b < 3 + t; b++) { c.fillStyle = ['#ff5252', '#ffd740', '#40c4ff', '#e040fb'][Math.floor(r() * 4)]; c.beginPath(); c.arc(x + (r() - 0.5) * w * 1.4, bot - h * 0.05 - r() * h * 0.1, h * 0.022, 0, 7); c.fill(); }
        }
    }
    function house(c, x, y, w, h, wall, roof, lit) {
        c.fillStyle = wall; c.fillRect(x, y - h, w, h);
        c.fillStyle = roof; c.beginPath(); c.moveTo(x - w * 0.12, y - h); c.lineTo(x + w / 2, y - h - w * 0.5); c.lineTo(x + w * 1.12, y - h); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - w * 0.12, y - h); c.lineTo(x + w / 2, y - h - w * 0.5); c.lineTo(x + w * 1.12, y - h); c.lineTo(x + w / 2, y - h - w * 0.36); c.fill();
        c.fillStyle = lit; for (const fx of [0.15, 0.6]) { c.fillRect(x + w * fx, y - h * 0.75, w * 0.25, h * 0.28); }
        c.fillStyle = 'rgba(0,0,0,0.25)'; for (const fx of [0.15, 0.6]) { c.fillRect(x + w * fx + w * 0.115, y - h * 0.75, w * 0.02, h * 0.28); c.fillRect(x + w * fx, y - h * 0.62, w * 0.25, h * 0.02); }
        c.fillStyle = '#4e342e'; c.fillRect(x + w * 0.4, y - h * 0.38, w * 0.2, h * 0.38);
        c.fillStyle = '#8d6e63'; c.fillRect(x + w * 0.7, y - h - w * 0.32, w * 0.1, w * 0.18);
    }
    function snowman(c, x, y, s) {
        c.fillStyle = '#fafafa'; c.strokeStyle = 'rgba(120,144,156,0.6)'; c.lineWidth = 1.5;
        for (const [dy, r] of [[-0.25, 0.3], [-0.7, 0.22], [-1.05, 0.16]]) { c.beginPath(); c.arc(x, y + dy * s, r * s, 0, 7); c.fill(); c.stroke(); }
        c.fillStyle = '#212121'; c.fillRect(x - 0.16 * s, y - 1.2 * s, 0.32 * s, 0.05 * s); c.fillRect(x - 0.11 * s, y - 1.45 * s, 0.22 * s, 0.25 * s);
        c.fillStyle = '#ff6d00'; c.beginPath(); c.moveTo(x, y - 1.04 * s); c.lineTo(x + 0.2 * s, y - 1.01 * s); c.lineTo(x, y - 0.98 * s); c.fill();
        c.fillStyle = '#212121'; for (const ex of [-0.05, 0.05]) { c.beginPath(); c.arc(x + ex * s, y - 1.1 * s, 0.022 * s, 0, 7); c.fill(); }
        c.fillStyle = '#d32f2f'; c.fillRect(x - 0.18 * s, y - 0.9 * s, 0.36 * s, 0.07 * s); c.fillRect(x + 0.08 * s, y - 0.86 * s, 0.07 * s, 0.25 * s);
    }
    function gift(c, x, y, w, h, col, band) {
        c.fillStyle = col; c.fillRect(x, y - h, w, h);
        c.fillStyle = band; c.fillRect(x + w * 0.42, y - h, w * 0.16, h); c.fillRect(x, y - h * 0.6, w, h * 0.14);
        c.beginPath(); c.ellipse(x + w * 0.38, y - h - 6, 8, 5, -0.5, 0, 7); c.ellipse(x + w * 0.62, y - h - 6, 8, 5, 0.5, 0, 7); c.fill();
    }

    const PICTURES = [
        { name: 'Winterdorf am Obig', paint(c, r) {
            const g = c.createLinearGradient(0, 0, 0, BH); g.addColorStop(0, '#1a237e'); g.addColorStop(0.55, '#7e57c2'); g.addColorStop(0.75, '#ffab91'); g.addColorStop(1, '#ffe0b2');
            c.fillStyle = g; c.fillRect(0, 0, BW, BH);
            c.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { c.globalAlpha = 0.4 + r() * 0.6; c.beginPath(); c.arc(r() * BW, r() * 160, r() * 1.6 + 0.4, 0, 7); c.fill(); } c.globalAlpha = 1;
            c.fillStyle = '#fff9c4'; c.beginPath(); c.arc(480, 70, 28, 0, 7); c.fill(); c.fillStyle = '#d1c4e9'; c.beginPath(); c.arc(492, 62, 25, 0, 7); c.fill();
            c.fillStyle = '#5c6bc0'; c.beginPath(); c.moveTo(0, 250); for (let x = 0; x <= BW; x += 40) c.lineTo(x, 180 + Math.sin(x / 70) * 30 + r() * 20); c.lineTo(BW, 300); c.lineTo(0, 300); c.fill();
            c.fillStyle = '#e8eaf6'; c.fillRect(0, 280, BW, 120);
            const cols = [['#ffccbc', '#b71c1c'], ['#d7ccc8', '#1b5e20'], ['#fff9c4', '#4e342e'], ['#c5cae9', '#880e4f'], ['#ffe0b2', '#263238']];
            for (let i = 0; i < 5; i++) house(c, 20 + i * 118, 310, 80, 60 + (i % 2) * 18, cols[i][0], cols[i][1], '#ffd54f');
            for (let i = 0; i < 5; i++) tree(c, 10 + i * 140 + r() * 30, 340 + r() * 20, 90 + r() * 30, '#2e7d32', r);
            snowman(c, 300, 385, 60);
            c.fillStyle = 'rgba(255,255,255,0.9)'; for (let i = 0; i < 90; i++) { c.beginPath(); c.arc(r() * BW, r() * BH, r() * 2.2 + 0.6, 0, 7); c.fill(); }
        } },
        { name: 'D Wiehnachtsstube', paint(c, r) {
            c.fillStyle = '#8d2a1f'; c.fillRect(0, 0, BW, BH);
            for (let x = 0; x < BW; x += 30) { c.fillStyle = x % 60 ? '#a1342a' : '#7f251b'; c.fillRect(x, 0, 30, 300); }
            c.fillStyle = '#6d4c41'; c.fillRect(0, 300, BW, 100);
            for (let x = 0; x < BW; x += 50) { c.fillStyle = x % 100 ? '#795548' : '#5d4037'; c.fillRect(x, 300, 50, 100); }
            // window with night and snow
            c.fillStyle = '#0d1b3d'; c.fillRect(40, 60, 150, 170); c.fillStyle = '#fff'; for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(40 + r() * 150, 60 + r() * 170, r() * 2 + 0.5, 0, 7); c.fill(); }
            c.fillStyle = '#fafafa'; c.fillRect(40, 210, 150, 20); c.strokeStyle = '#efebe9'; c.lineWidth = 8; c.strokeRect(40, 60, 150, 170); c.beginPath(); c.moveTo(115, 60); c.lineTo(115, 230); c.moveTo(40, 145); c.lineTo(190, 145); c.stroke();
            // fireplace
            c.fillStyle = '#bcaaa4'; c.fillRect(380, 160, 190, 150); c.fillStyle = '#3e2723'; c.fillRect(410, 210, 130, 100);
            c.fillStyle = '#ff9800'; c.beginPath(); c.moveTo(430, 300); c.quadraticCurveTo(475, 200, 520, 300); c.fill(); c.fillStyle = '#ffeb3b'; c.beginPath(); c.moveTo(450, 300); c.quadraticCurveTo(475, 240, 500, 300); c.fill();
            c.fillStyle = '#8d6e63'; c.fillRect(370, 150, 210, 16);
            for (let i = 0; i < 4; i++) { c.fillStyle = ['#c62828', '#2e7d32', '#1565c0', '#f9a825'][i]; c.fillRect(392 + i * 45, 166, 24, 34); c.fillStyle = '#fff'; c.fillRect(392 + i * 45, 166, 24, 8); }
            for (let i = 0; i < 3; i++) { c.fillStyle = '#fffde7'; c.fillRect(420 + i * 50, 120, 10, 30); c.fillStyle = '#ffca28'; c.beginPath(); c.ellipse(425 + i * 50, 112, 4, 8, 0, 0, 7); c.fill(); }
            tree(c, 270, 330, 260, '#1b5e20', r);
            c.fillStyle = '#ffd54f'; star(c, 270, 64, 18);
            const gc = [['#e53935', '#ffeb3b'], ['#1e88e5', '#fff'], ['#43a047', '#e53935'], ['#8e24aa', '#ffd54f'], ['#fb8c00', '#1565c0']];
            for (let i = 0; i < 5; i++) gift(c, 170 + i * 45 + r() * 10, 370 + r() * 10, 36 + r() * 14, 26 + r() * 16, gc[i][0], gc[i][1]);
            c.fillStyle = '#4e342e'; c.fillRect(60, 300, 120, 70); c.fillStyle = '#d84315'; c.fillRect(55, 280, 130, 30);
            c.fillStyle = '#ff8a65'; c.beginPath(); c.arc(120, 270, 22, 0, 7); c.fill();
        } },
        { name: 'Schlittelhang bi Nacht', paint(c, r) {
            const g = c.createLinearGradient(0, 0, 0, BH); g.addColorStop(0, '#000428'); g.addColorStop(1, '#004e92'); c.fillStyle = g; c.fillRect(0, 0, BW, BH);
            // northern lights
            for (let k = 0; k < 3; k++) { const a = c.createLinearGradient(0, 40 + k * 30, 0, 160 + k * 30); a.addColorStop(0, 'rgba(105,240,174,0)'); a.addColorStop(0.5, ['rgba(105,240,174,0.45)', 'rgba(64,196,255,0.35)', 'rgba(234,128,252,0.3)'][k]); a.addColorStop(1, 'rgba(105,240,174,0)'); c.fillStyle = a; c.beginPath(); c.moveTo(0, 60 + k * 30); for (let x = 0; x <= BW; x += 30) c.lineTo(x, 60 + k * 30 + Math.sin(x / 60 + k) * 30); for (let x = BW; x >= 0; x -= 30) c.lineTo(x, 150 + k * 30 + Math.sin(x / 50 + k) * 25); c.fill(); }
            c.fillStyle = '#fff'; for (let i = 0; i < 120; i++) { c.globalAlpha = 0.3 + r() * 0.7; c.fillRect(r() * BW, r() * 220, 1.5, 1.5); } c.globalAlpha = 1;
            c.fillStyle = '#cfd8dc'; c.beginPath(); c.moveTo(0, 210); c.lineTo(120, 120); c.lineTo(220, 200); c.lineTo(330, 100); c.lineTo(460, 210); c.lineTo(540, 150); c.lineTo(BW, 200); c.lineTo(BW, BH); c.lineTo(0, BH); c.fill();
            c.fillStyle = '#eceff1'; c.beginPath(); c.moveTo(0, 260); c.quadraticCurveTo(300, 200, BW, 330); c.lineTo(BW, BH); c.lineTo(0, BH); c.fill();
            for (let i = 0; i < 9; i++) tree(c, 30 + i * 70 + r() * 20, 270 + i * 9 + r() * 10, 60 + r() * 30, '#1b5e20', r, false);
            house(c, 440, 300, 90, 60, '#a1887f', '#4e342e', '#ffca28');
            // sledges with figures
            for (const [x, y, col] of [[150, 330, '#d32f2f'], [300, 350, '#1976d2'], [210, 385, '#388e3c']]) {
                c.fillStyle = '#6d4c41'; c.fillRect(x - 26, y, 52, 6); c.strokeStyle = '#424242'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 30, y + 10); c.lineTo(x + 30, y + 10); c.quadraticCurveTo(x + 38, y + 10, x + 36, y + 2); c.stroke();
                c.fillStyle = col; c.fillRect(x - 10, y - 24, 20, 24); c.fillStyle = '#ffe0bd'; c.beginPath(); c.arc(x, y - 32, 9, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.moveTo(x - 10, y - 36); c.lineTo(x + 14, y - 52); c.lineTo(x + 10, y - 34); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x + 14, y - 52, 4, 0, 7); c.fill();
            }
            c.fillStyle = '#fffde7'; for (let i = 0; i < 8; i++) { const x = 60 + i * 70, y = 250 + i * 12; c.fillStyle = '#5d4037'; c.fillRect(x, y - 30, 3, 30); c.fillStyle = '#ffeb3b'; c.beginPath(); c.arc(x + 1.5, y - 33, 5, 0, 7); c.fill(); }
        } },
        { name: 'Wiehnachtsmärt', paint(c, r) {
            const g = c.createLinearGradient(0, 0, 0, BH); g.addColorStop(0, '#0d1b3d'); g.addColorStop(1, '#283593'); c.fillStyle = g; c.fillRect(0, 0, BW, BH);
            c.fillStyle = '#3949ab'; for (let i = 0; i < 6; i++) { const h = 120 + r() * 80; c.fillRect(i * 100 + r() * 20, 260 - h, 80, h); c.fillStyle = '#ffd54f'; for (let w = 0; w < 6; w++) c.fillRect(i * 100 + 12 + (w % 3) * 22, 270 - h + 14 + Math.floor(w / 3) * 30, 10, 14); c.fillStyle = '#3949ab'; }
            // church tower
            c.fillStyle = '#5c6bc0'; c.fillRect(270, 60, 60, 200); c.beginPath(); c.moveTo(262, 60); c.lineTo(300, -10); c.lineTo(338, 60); c.fill(); c.fillStyle = '#fff59d'; c.beginPath(); c.arc(300, 110, 16, 0, 7); c.fill(); c.strokeStyle = '#3e2723'; c.lineWidth = 2; c.beginPath(); c.moveTo(300, 110); c.lineTo(300, 98); c.moveTo(300, 110); c.lineTo(310, 114); c.stroke();
            c.fillStyle = '#cfd8dc'; c.fillRect(0, 300, BW, 100);
            // light chain
            c.strokeStyle = '#212121'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 150); for (let x = 0; x <= BW; x += 100) c.quadraticCurveTo(x + 50, 190, x + 100, 150); c.stroke();
            for (let x = 10; x < BW; x += 20) { const y = 150 + Math.sin(((x % 100) / 100) * Math.PI) * 20; c.fillStyle = ['#ff5252', '#ffd740', '#69f0ae', '#40c4ff'][(x / 20 | 0) % 4]; c.beginPath(); c.arc(x, y + 4, 4, 0, 7); c.fill(); }
            const stalls = [['#c62828', 'Glüehwii'], ['#2e7d32', 'Guetzli'], ['#1565c0', 'Cheerze'], ['#6a1b9a', 'Marroni']];
            stalls.forEach(([col], i) => {
                const x = 15 + i * 148;
                c.fillStyle = '#8d6e63'; c.fillRect(x, 230, 130, 90);
                c.fillStyle = col; c.beginPath(); c.moveTo(x - 10, 236); c.lineTo(x + 65, 190); c.lineTo(x + 140, 236); c.fill();
                c.fillStyle = '#fff'; for (let k = 0; k < 7; k++) c.fillRect(x - 6 + k * 20, 236, 10, 10);
                c.fillStyle = '#ffe082'; c.fillRect(x + 10, 255, 110, 40);
                for (let k = 0; k < 6; k++) { c.fillStyle = ['#e53935', '#fdd835', '#43a047', '#fb8c00', '#8e24aa', '#1e88e5'][(k + i) % 6]; c.beginPath(); c.arc(x + 22 + k * 17, 280, 6, 0, 7); c.fill(); }
                c.fillStyle = '#5d4037'; c.fillRect(x, 295, 130, 25);
            });
            for (let i = 0; i < 14; i++) { const x = 20 + r() * 560, y = 340 + r() * 50; c.fillStyle = ['#c62828', '#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a'][i % 5]; c.fillRect(x - 7, y - 26, 14, 26); c.fillStyle = '#ffe0bd'; c.beginPath(); c.arc(x, y - 32, 7, 0, 7); c.fill(); c.fillStyle = ['#fff', '#d32f2f', '#fbc02d'][i % 3]; c.beginPath(); c.arc(x, y - 36, 7, Math.PI, 0); c.fill(); }
            c.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 80; i++) { c.beginPath(); c.arc(r() * BW, r() * BH, r() * 2 + 0.5, 0, 7); c.fill(); }
        } },
        { name: 'Guetzli-Bachstube', paint(c, r) {
            c.fillStyle = '#fff3e0'; c.fillRect(0, 0, BW, BH);
            for (let y = 0; y < 220; y += 40) for (let x = (y / 40 % 2) * 20; x < BW; x += 40) { c.fillStyle = '#ffe0b2'; c.fillRect(x, y, 20, 20); }
            c.fillStyle = '#a1887f'; c.fillRect(0, 220, BW, 180);
            for (let x = 0; x < BW; x += 60) { c.fillStyle = 'rgba(0,0,0,0.08)'; c.fillRect(x, 220, 2, 180); }
            // baking tray
            c.fillStyle = '#9e9e9e'; c.fillRect(60, 240, 300, 140); c.fillStyle = '#bdbdbd'; c.fillRect(68, 248, 284, 124);
            const kinds = ['star', 'heart', 'moon', 'round', 'tree'];
            for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
                const x = 100 + i * 70, y = 280 + j * 38, k = kinds[(i + j * 2) % 5];
                c.fillStyle = k === 'star' ? '#d7a86e' : k === 'heart' ? '#8d4b2a' : '#e3b778';
                if (k === 'star') { star(c, x, y, 16); c.fillStyle = '#fff'; star(c, x, y, 11); }
                else if (k === 'heart') { c.beginPath(); c.moveTo(x, y + 12); c.bezierCurveTo(x - 22, y - 4, x - 8, y - 18, x, y - 6); c.bezierCurveTo(x + 8, y - 18, x + 22, y - 4, x, y + 12); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); }
                else if (k === 'moon') { c.beginPath(); c.arc(x, y, 14, 0, 7); c.fill(); c.fillStyle = '#bdbdbd'; c.beginPath(); c.arc(x + 7, y - 4, 12, 0, 7); c.fill(); }
                else if (k === 'tree') { c.beginPath(); c.moveTo(x - 13, y + 13); c.lineTo(x, y - 15); c.lineTo(x + 13, y + 13); c.fill(); c.fillStyle = '#e53935'; c.beginPath(); c.arc(x - 3, y + 3, 2.5, 0, 7); c.arc(x + 4, y - 4, 2.5, 0, 7); c.fill(); }
                else { c.beginPath(); c.arc(x, y, 13, 0, 7); c.fill(); c.fillStyle = '#c62828'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
            }
            // bowl, rolling pin, flour, cookie cutters
            c.fillStyle = '#4fc3f7'; c.beginPath(); c.ellipse(470, 260, 80, 22, 0, 0, Math.PI); c.lineTo(390, 260); c.fill(); c.fillStyle = '#0288d1'; c.beginPath(); c.ellipse(470, 260, 80, 18, 0, 0, 7); c.fill(); c.fillStyle = '#ffe0b2'; c.beginPath(); c.ellipse(470, 258, 66, 13, 0, 0, 7); c.fill();
            c.fillStyle = '#d7ccc8'; c.fillRect(400, 330, 150, 22); c.fillStyle = '#8d6e63'; c.fillRect(380, 336, 22, 10); c.fillRect(548, 336, 22, 10);
            c.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(420 + r() * 140, 365 + r() * 25, r() * 3 + 1, 0, 7); c.fill(); }
            c.strokeStyle = '#90a4ae'; c.lineWidth = 3; c.fillStyle = 'transparent'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 7 : 16; c.lineTo(560 + Math.cos(a) * q, 300 + Math.sin(a) * q); } c.closePath(); c.stroke();
            // window with snow, recipe card, candle
            c.fillStyle = '#90caf9'; c.fillRect(420, 30, 140, 120); c.fillStyle = '#fff'; c.fillRect(420, 130, 140, 20); for (let i = 0; i < 30; i++) { c.beginPath(); c.arc(420 + r() * 140, 30 + r() * 100, r() * 2 + 0.8, 0, 7); c.fill(); }
            c.strokeStyle = '#fff'; c.lineWidth = 7; c.strokeRect(420, 30, 140, 120); c.beginPath(); c.moveTo(490, 30); c.lineTo(490, 150); c.stroke();
            c.fillStyle = '#fffde7'; c.save(); c.translate(150, 110); c.rotate(-0.08); c.fillRect(-90, -60, 180, 120); c.fillStyle = '#c62828'; c.font = 'bold 20px serif'; c.fillText('Mailänderli', -70, -28); c.fillStyle = '#5d4037'; for (let l = 0; l < 4; l++) c.fillRect(-70, -10 + l * 16, 120 - l * 15, 4); c.restore();
            c.fillStyle = '#c62828'; c.fillRect(330, 150, 18, 60); c.fillStyle = '#ffca28'; c.beginPath(); c.ellipse(339, 140, 6, 12, 0, 0, 7); c.fill();
        } },
    ];

    // ---------- piece geometry ----------
    function edgeTo(p, x0, y0, x1, y1, d, s) {
        if (!d) { p.lineTo(x1, y1); return; }
        const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = uy, ny = -ux, h = d * s * 0.24;
        const P = (u, v) => [x0 + ux * u * L + nx * v * h, y0 + uy * u * L + ny * v * h];
        p.lineTo(...P(0.36, 0));
        p.bezierCurveTo(...P(0.42, 0.08), ...P(0.29, 1.0), ...P(0.5, 1.0));
        p.bezierCurveTo(...P(0.71, 1.0), ...P(0.58, 0.08), ...P(0.64, 0));
        p.lineTo(x1, y1);
    }
    function piecePath(pc, pw, ph) {
        const s = Math.min(pw, ph), p = new Path2D();
        p.moveTo(0, 0);
        edgeTo(p, 0, 0, pw, 0, pc.e[0], s);
        edgeTo(p, pw, 0, pw, ph, pc.e[1], s);
        edgeTo(p, pw, ph, 0, ph, pc.e[2], s);
        edgeTo(p, 0, ph, 0, 0, pc.e[3], s);
        p.closePath();
        return p;
    }

    // ---------- state ----------
    const cv = $('table'), ctx = cv.getContext('2d');
    const hit = document.createElement('canvas').getContext('2d');
    const pic = document.createElement('canvas'); pic.width = BW * RES; pic.height = BH * RES;
    let W = 0, H = 0, DPR = 1;
    const view = { s: 1, ox: 0, oy: 0 };
    let P = null;      // puzzle: { size, pieces, pw, ph, pad, bounds, time, done, ghost, picName }
    let photo = null;  // uploaded image

    function paintPicture(idx) {
        const c = pic.getContext('2d');
        c.setTransform(RES, 0, 0, RES, 0, 0);
        if (idx < 0 && photo) {
            const sc = Math.max(BW / photo.width, BH / photo.height), w = photo.width * sc, h = photo.height * sc;
            c.drawImage(photo, (BW - w) / 2, (BH - h) / 2, w, h);
            return 'Eigets Foti';
        }
        PICTURES[idx].paint(c, rng(idx * 977 + 13));
        return PICTURES[idx].name;
    }

    function newPuzzle(sizeIdx, picIdx) {
        const { c: cols, r: rows } = SIZES[sizeIdx];
        const name = paintPicture(picIdx);
        const pw = BW / cols, ph = BH / rows, s = Math.min(pw, ph), pad = Math.ceil(s * 0.3);
        // random tabs: horizontal edges hz[r][c] between row r-1 and r, vertical vt[r][c] between col c-1 and c
        const hz = [], vt = [];
        for (let r = 0; r <= rows; r++) { hz[r] = []; for (let c = 0; c < cols; c++) hz[r][c] = r === 0 || r === rows ? 0 : (Math.random() < 0.5 ? 1 : -1); }
        for (let r = 0; r < rows; r++) { vt[r] = []; for (let c = 0; c <= cols; c++) vt[r][c] = c === 0 || c === cols ? 0 : (Math.random() < 0.5 ? 1 : -1); }
        const pieces = [];
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
            // edge value = +1 means tab sticks out of this piece
            const pc = { r, c, e: [-hz[r][c], vt[r][c + 1], hz[r + 1][c], -vt[r][c]], cx: c * pw, cy: r * ph, x: 0, y: 0, g: pieces.length, locked: false };
            pc.path = piecePath(pc, pw, ph);
            pc.img = renderPiece(pc, pw, ph, pad);
            pieces.push(pc);
        }
        P = { size: sizeIdx, pieces, pw, ph, pad, time: 0, done: false, ghost: store.get('puzzle.ghost', true), picName: name, picIdx };
        scatter();
        fit();
        showOverlay(null);
        hud(); render();
    }

    function renderPiece(pc, pw, ph, pad) {
        const cnv = document.createElement('canvas');
        cnv.width = Math.ceil((pw + pad * 2) * RES); cnv.height = Math.ceil((ph + pad * 2) * RES);
        const c = cnv.getContext('2d');
        c.setTransform(RES, 0, 0, RES, pad * RES, pad * RES);
        c.save(); c.clip(pc.path);
        c.drawImage(pic, -pc.cx, -pc.cy, BW, BH);
        c.restore();
        // bevel: light top-left, dark bottom-right
        c.save(); c.clip(pc.path);
        c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,0.35)'; c.translate(1, 1); c.stroke(pc.path);
        c.translate(-2, -2); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.stroke(pc.path);
        c.restore();
        c.lineWidth = 0.8; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.stroke(pc.path);
        return cnv;
    }

    // lay the loose pieces around (landscape) or below (portrait) the board
    function scatter() {
        const loose = P.pieces.filter(p => !p.locked);
        const portrait = H > W * 1.1;
        const { pw, ph } = P;
        const gap = 1.35;
        let spots = [];
        if (portrait) {
            const cols = Math.max(2, Math.floor(BW / (pw * gap))), rows = Math.ceil(loose.length / cols);
            for (let k = 0; k < loose.length; k++) spots.push([(k % cols) * (BW - pw) / Math.max(1, cols - 1), BH + ph * 0.6 + Math.floor(k / cols) * ph * gap]);
            P.bounds = { x0: -P.pad, y0: -P.pad, x1: BW + P.pad, y1: BH + ph * 0.6 + rows * ph * gap + P.pad };
        } else {
            const side = Math.ceil(loose.length / 2), colsSide = Math.max(1, Math.ceil(side / Math.max(1, Math.floor(BH * 1.2 / (ph * gap)))));
            const perCol = Math.ceil(side / colsSide);
            for (let k = 0; k < loose.length; k++) {
                const left = k % 2 === 0, idx = Math.floor(k / 2), col = Math.floor(idx / perCol), row = idx % perCol;
                const x = left ? -(col + 1) * pw * gap - ph * 0.2 : BW + ph * 0.2 + col * pw * gap + (pw * gap - pw);
                spots.push([x, -BH * 0.1 + row * ph * gap]);
            }
            const w = colsSide * pw * gap + ph * 0.2;
            P.bounds = { x0: -w - P.pad, y0: -BH * 0.1 - P.pad, x1: BW + w + P.pad, y1: Math.max(BH, -BH * 0.1 + perCol * ph * gap) + P.pad };
        }
        // shuffle pieces onto the spots; each becomes its own group again if it was loose
        for (let k = loose.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [loose[k], loose[j]] = [loose[j], loose[k]]; }
        const groups = new Map();
        for (const p of loose) { if (!groups.has(p.g)) groups.set(p.g, []); groups.get(p.g).push(p); }
        let k = 0;
        for (const grp of groups.values()) {
            const [sx, sy] = spots[k++] || [0, BH];
            const a = grp[0], dx = sx - a.x, dy = sy - a.y;
            // a joined group keeps its shape: move all by the anchor's delta
            const ax = a.cx, ay = a.cy;
            for (const p of grp) { p.x = sx + (p.cx - ax); p.y = sy + (p.cy - ay); }
            void dx; void dy;
        }
    }

    function fit() {
        const b = P ? P.bounds : { x0: -50, y0: -50, x1: BW + 50, y1: BH + 50 };
        view.s = Math.min(W / (b.x1 - b.x0), H / (b.y1 - b.y0));
        view.ox = (W - (b.x1 - b.x0) * view.s) / 2 - b.x0 * view.s;
        view.oy = (H - (b.y1 - b.y0) * view.s) / 2 - b.y0 * view.s;
    }

    function resize() {
        const r = cv.getBoundingClientRect();
        DPR = Math.min(2, window.devicePixelRatio || 1);
        W = r.width; H = r.height;
        cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
        if (P && !P.done) { /* keep layout, refit */ }
        fit(); render();
    }

    function render() {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.save();
        ctx.translate(view.ox, view.oy); ctx.scale(view.s, view.s);
        // board
        ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(0, 0, BW, BH);
        ctx.strokeStyle = 'rgba(255,213,79,0.6)'; ctx.lineWidth = 2 / view.s; ctx.strokeRect(0, 0, BW, BH);
        if (P && P.ghost && !P.done) { ctx.globalAlpha = 0.16; ctx.drawImage(pic, 0, 0, BW, BH); ctx.globalAlpha = 1; }
        if (P) {
            const pad = P.pad;
            for (const p of P.pieces) {
                if (!p.locked && !P.done) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 6 * view.s; ctx.shadowOffsetY = 2; }
                ctx.drawImage(p.img, p.x - pad, p.y - pad, P.pw + pad * 2, P.ph + pad * 2);
                if (!p.locked && !P.done) ctx.restore();
            }
            if (P.done) { ctx.drawImage(pic, 0, 0, BW, BH); }
        }
        ctx.restore();
    }

    // ---------- interaction ----------
    let drag = null;
    const toWorld = (sx, sy) => [(sx - view.ox) / view.s, (sy - view.oy) / view.s];

    function pieceAt(wx, wy) {
        for (let i = P.pieces.length - 1; i >= 0; i--) {
            const p = P.pieces[i];
            if (p.locked) continue;
            if (hit.isPointInPath(p.path, wx - p.x, wy - p.y)) return p;
        }
        return null;
    }

    cv.addEventListener('pointerdown', e => {
        if (!P || P.done) return;
        const [wx, wy] = toWorld(e.offsetX, e.offsetY);
        const p = pieceAt(wx, wy);
        if (!p) return;
        cv.setPointerCapture(e.pointerId);
        const grp = P.pieces.filter(q => q.g === p.g);
        // bring group to the top
        P.pieces = P.pieces.filter(q => q.g !== p.g).concat(grp);
        drag = { id: e.pointerId, grp, lx: wx, ly: wy };
        Sound.note(700, 0, 0.03, 0.02, 'triangle');
        render();
    });
    cv.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        const [wx, wy] = toWorld(e.offsetX, e.offsetY);
        const dx = wx - drag.lx, dy = wy - drag.ly;
        drag.lx = wx; drag.ly = wy;
        for (const p of drag.grp) { p.x += dx; p.y += dy; }
        render();
    });
    const drop = e => {
        if (!drag || e.pointerId !== drag.id) return;
        const grp = drag.grp; drag = null;
        settle(grp);
        render();
    };
    cv.addEventListener('pointerup', drop);
    cv.addEventListener('pointercancel', drop);

    function settle(grp) {
        const snap = Math.min(P.pw, P.ph) * 0.28;
        let joined = false;
        // 1) onto the board
        const a = grp[0];
        if (Math.abs(a.x - a.cx) < snap && Math.abs(a.y - a.cy) < snap) {
            for (const p of grp) { p.x = p.cx; p.y = p.cy; p.locked = true; }
            lockedSound();
        } else {
            // 2) to neighbouring pieces
            const ids = new Set(grp.map(p => p.g));
            outer: for (const p of grp) {
                for (const q of P.pieces) {
                    if (ids.has(q.g) || Math.abs(q.r - p.r) + Math.abs(q.c - p.c) !== 1) continue;
                    const ex = q.cx - p.cx, ey = q.cy - p.cy;
                    const dx = (q.x - p.x) - ex, dy = (q.y - p.y) - ey;
                    if (Math.abs(dx) < snap && Math.abs(dy) < snap) {
                        for (const m of grp) { m.x += dx; m.y += dy; }
                        const g2 = q.g, locked = q.locked;
                        for (const m of grp) { m.g = g2; if (locked) m.locked = true; }
                        joined = true;
                        if (locked) lockedSound(); else { Sound.note(880, 0, 0.06, 0.05, 'triangle'); vibrate(15); }
                        break outer;
                    }
                }
            }
            if (joined) {
                // the bigger group may now touch more neighbours
                const g = P.pieces.filter(p => p.g === grp[0].g);
                if (!g[0].locked) return settle(g);
            }
        }
        if (P.pieces.every(p => p.locked)) win();
        hud();
    }
    function lockedSound() { Sound.note(1046, 0, 0.08, 0.06, 'triangle'); Sound.note(1318, 0.06, 0.08, 0.05, 'triangle'); vibrate(20); }

    function score() {
        const n = P.pieces.length, par = n * 7;
        const f = Math.max(0.35, Math.min(1.6, par / Math.max(1, P.time)));
        return Math.round(n * 30 * f * (P.ghost ? 1 : 1.3));
    }

    function win() {
        P.done = true;
        const s = score(), key = 'puzzle.best' + P.size, rec = s > store.get(key, 0);
        if (rec) store.set(key, s);
        Sound.jingle(); vibrate([40, 40, 80]);
        render();
        setTimeout(() => {
            $('overTitle').textContent = rec ? '🧩 Fertig – neue Rekord!' : '🧩 Fertig!';
            $('overScore').textContent = `${fmt(s)} Pünkt`;
            $('overText').textContent = `«${P.picName}» · ${P.pieces.length} Teili · ${clock(P.time)}${P.ghost ? '' : ' · ohni Vorlag (+30 %)'}`;
            Kit.Scores.show($('overScores'), GAME, s, P.pieces.length);
            showOverlay($('overOverlay'));
        }, 1200);
    }

    const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    function hud() {
        $('hudPieces').textContent = P ? `${P.pieces.filter(p => p.locked).length}/${P.pieces.length}` : '–';
        $('hudTime').textContent = P ? clock(P.time) : '0:00';
        $('hudPic').textContent = P ? P.picName : '–';
        $('ghostBtn').classList.toggle('on', !!(P && P.ghost));
    }

    // ---------- menu ----------
    let chosenPic = 0;
    function buildMenu() {
        const box = $('pics');
        box.innerHTML = '';
        PICTURES.forEach((pp, i) => {
            const c = document.createElement('canvas');
            c.width = 150; c.height = 100;
            const x = c.getContext('2d'); x.scale(0.25, 0.25); pp.paint(x, rng(i * 977 + 13));
            const b = document.createElement('button');
            b.className = 'pic' + (i === chosenPic ? ' on' : '');
            b.title = pp.name;
            b.appendChild(c);
            b.addEventListener('click', () => { chosenPic = i; buildMenu(); });
            box.appendChild(b);
        });
        const up = document.createElement('button');
        up.className = 'pic upload' + (chosenPic === -1 ? ' on' : '');
        if (photo) { const c = document.createElement('canvas'); c.width = 150; c.height = 100; const x = c.getContext('2d'); const sc = Math.max(150 / photo.width, 100 / photo.height); x.drawImage(photo, (150 - photo.width * sc) / 2, (100 - photo.height * sc) / 2, photo.width * sc, photo.height * sc); up.appendChild(c); }
        else up.innerHTML = '📷<br><small>Eigets Foti</small>';
        up.addEventListener('click', () => $('file').click());
        box.appendChild(up);
        $('record').textContent = SIZES.map((s, k) => store.get('puzzle.best' + k, 0) ? `${s.c * s.r} Teili: ${fmt(store.get('puzzle.best' + k, 0))}` : '').filter(Boolean).join(' · ');
    }
    $('file').addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const img = new Image();
        img.onload = () => { photo = img; chosenPic = -1; buildMenu(); URL.revokeObjectURL(img.src); };
        img.src = URL.createObjectURL(f);
    });
    document.querySelectorAll('[data-size]').forEach(b => b.addEventListener('click', () => newPuzzle(+b.dataset.size, chosenPic)));
    $('menuBtn').addEventListener('click', () => { buildMenu(); showOverlay($('titleOverlay')); });
    $('againBtn').addEventListener('click', () => { buildMenu(); showOverlay($('titleOverlay')); });
    $('ghostBtn').addEventListener('click', () => { if (!P) return; P.ghost = !P.ghost; store.set('puzzle.ghost', P.ghost); hud(); render(); });
    $('sortBtn').addEventListener('click', () => { if (P && !P.done) { scatter(); fit(); render(); } });
    $('peekBtn').addEventListener('pointerdown', () => { if (P) { P.peek = true; peek(true); } });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('peekBtn').addEventListener(ev, () => peek(false));
    function peek(on) {
        const el = $('peekImg');
        if (on && P) { el.src = pic.toDataURL(); el.hidden = false; } else el.hidden = true;
    }
    addEventListener('resize', resize);

    let last = performance.now();
    function frame(t) {
        const dt = Math.min(0.5, (t - last) / 1000); last = t;
        if (P && !P.done && !document.hidden && !document.querySelector('.overlay.show')) {
            const before = Math.floor(P.time);
            P.time += dt;
            if (Math.floor(P.time) !== before) hud();
        }
        requestAnimationFrame(frame);
    }

    Kit.init();
    buildMenu();
    resize();
    hud();
    requestAnimationFrame(frame);
})();
