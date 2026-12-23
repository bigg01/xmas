// Glöggli-Konzert – a rhythm game with four bells. The player rings the melody of traditional (public domain) carols.
// `buildChart` turns a song into notes; `press`, `release` and `advance` judge them. None of these touch the DOM.
// Song time comes from performance.now(); `audioOff` maps it to the audio clock for the scheduled accompaniment.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;

const W = 420, H = 640;
const LANES = 4, LANE_W = 92, LANE_X0 = (W - LANES * LANE_W) / 2;
const HIT_Y = 540, TOP_Y = 118;
const COLORS = ['#ef5350', '#66bb6a', '#42a5f5', '#ab47bc'];
const KEY_LABELS = ['D', 'F', 'J', 'K'];
const KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
const PERFECT = 0.055, GOOD = 0.105, OKAY = 0.16;
const HOLD_MIN = 1;                  // melody notes at least this long (seconds) become hold notes
const LEVELS = [
    { name: 'Gmüetlich', speed: 0.9, fall: 2.1 },
    { name: 'Lüpfig', speed: 1, fall: 1.7 },
    { name: 'Wild', speed: 1.12, fall: 1.35 },
];

// Melody: "pitch:beats", r = rest, | = bar line (a short first bar is the pickup, taken off the last bar).
// chords: one per bar, "C/G" = two halves. bpm counts the beats used in the melody (eighths for Stille Nacht).
const SONGS = [
    {
        id: 'stille', name: 'Stilli Nacht', bpm: 132, bar: 6, times: 1,
        melody: `G4:1.5 A4:.5 G4:1 E4:3 | G4:1.5 A4:.5 G4:1 E4:3 | D5:2 D5:1 B4:3 | C5:2 C5:1 G4:3 |
            A4:2 A4:1 C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 E4:3 | A4:2 A4:1 C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 E4:3 |
            D5:2 D5:1 F5:1.5 D5:.5 B4:1 | C5:3 E5:3 | C5:1.5 G4:.5 E4:1 G4:1.5 F4:.5 D4:1 | C4:6`,
        chords: 'C C G C F C F C G C C/G C',
    },
    {
        id: 'tannenbaum', name: 'O Tannebaum', bpm: 100, bar: 3, times: 2,
        melody: `C4:.5 | F4:.75 F4:.25 F4:1.5 G4:.5 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4:1 E4:1 | G4:1 F4:1 r:.5 C5:.5 |
            C5:.5 A4:.5 D5:1.5 C5:.5 | C5:.5 Bb4:.5 Bb4:1.5 Bb4:.5 | Bb4:.5 G4:.5 C5:1.5 Bb4:.5 | Bb4:.5 A4:.5 A4:1 r:.5 C4:.5 |
            F4:.75 F4:.25 F4:1.5 G4:.5 | A4:.75 A4:.25 A4:1.5 A4:.5 | G4:.5 A4:.5 Bb4:1 E4:1 | G4:1 F4:1 r:.5`,
        chords: 'F F C F F C C F F F C F',
    },
    {
        id: 'wish', name: 'We Wish You a Merry Christmas', bpm: 148, bar: 3, times: 2,
        melody: `C4:1 | F4:1 F4:.5 G4:.5 F4:.5 E4:.5 | D4:1 D4:1 D4:1 | G4:1 G4:.5 A4:.5 G4:.5 F4:.5 | E4:1 C4:1 C4:1 |
            A4:1 A4:.5 Bb4:.5 A4:.5 G4:.5 | F4:1 D4:1 C4:.5 C4:.5 | D4:1 G4:1 E4:1 | F4:2 C4:1 |
            F4:1 F4:1 F4:1 | E4:2 E4:1 | F4:1 E4:1 D4:1 | C4:2 G4:1 | A4:1 G4:1 F4:1 | C5:1 C4:1 C4:.5 C4:.5 | D4:1 G4:1 E4:1 | F4:2`,
        chords: 'F Bb G C A Dm C F F C G C F F C F',
    },
    {
        id: 'joy', name: 'Joy to the World', bpm: 116, bar: 4, times: 1,
        melody: `C5:2 B4:1.5 A4:.5 | G4:3 F4:1 | E4:2 D4:2 | C4:3 G4:1 | A4:3 A4:1 | B4:3 B4:1 | C5:3 C5:1 |
            C5:1 B4:1 A4:1 G4:1 | G4:1.5 F4:.5 E4:1 C5:1 | C5:1 B4:1 A4:1 G4:1 | G4:1.5 F4:.5 E4:1 E4:1 |
            E4:1 E4:1 E4:1 E4:.5 F4:.5 | G4:3 F4:.5 E4:.5 | D4:1 D4:1 D4:1 D4:.5 E4:.5 | F4:3 E4:.5 D4:.5 |
            C4:1 C5:2 A4:1 | G4:1.5 F4:.5 E4:1 F4:1 | E4:2 D4:2 | C4:4`,
        chords: 'C C C/G C F G C C C C C C C G G C/F C C/G C',
    },
    {
        id: 'herbei', name: 'Herbii, o ihr Gläubige', bpm: 112, bar: 4, times: 1,
        melody: `F4:1 | F4:2 C4:1 F4:1 | G4:2 C4:2 | A4:1 G4:1 A4:1 Bb4:1 | A4:2 G4:1 F4:1 | F4:2 E4:1 D4:1 | E4:1 F4:1 G4:1 A4:1 |
            E4:2 D4:1.5 C4:.5 | C4:4 | C5:2 Bb4:1 A4:1 | Bb4:2 A4:2 | G4:1 A4:1 F4:1 G4:1 | E4:1.5 D4:.5 C4:1 F4:1 |
            F4:1 E4:1 F4:1 G4:1 | F4:2 C4:1 A4:1 | A4:1 G4:1 A4:1 Bb4:1 | A4:2 G4:1 A4:1 | Bb4:1 A4:1 G4:1 F4:1 | E4:2 F4:1 Bb4:1 |
            A4:2 G4:1.5 F4:.5 | F4:3`,
        chords: 'F C F F/C Dm C C/G C F Bb/F C/Dm C F F F F/C Bb/G C/Bb F/C F',
    },
    {
        id: 'jingle', name: 'Jingle Bells', bpm: 176, bar: 4, times: 1,
        melody: `G4:1 E5:1 D5:1 C5:1 | G4:3 G4:.5 G4:.5 | G4:1 E5:1 D5:1 C5:1 | A4:4 | A4:1 F5:1 E5:1 D5:1 | B4:4 | G5:1 G5:1 F5:1 D5:1 | E5:4 |
            G4:1 E5:1 D5:1 C5:1 | G4:4 | G4:1 E5:1 D5:1 C5:1 | A4:3 A4:1 | A4:1 F5:1 E5:1 D5:1 | G5:1 G5:1 G5:1 G5:1 | A5:1 G5:1 F5:1 D5:1 | C5:2 G5:2 |
            E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 | F5:1 F5:1 F5:1.5 F5:.5 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | E5:1 D5:1 D5:1 E5:1 | D5:2 G5:2 |
            E5:1 E5:1 E5:2 | E5:1 E5:1 E5:2 | E5:1 G5:1 C5:1.5 D5:.5 | E5:4 | F5:1 F5:1 F5:1.5 F5:.5 | F5:1 E5:1 E5:1 E5:.5 E5:.5 | G5:1 G5:1 F5:1 D5:1 | C5:4`,
        chords: 'C C C F Dm G G C C C C F Dm G G C C C C C F C D G C C C C F C G C',
    },
    {
        id: 'deck', name: 'Deck the Halls', bpm: 138, bar: 4, times: 2,
        melody: `C5:1.5 Bb4:.5 A4:1 G4:1 | F4:1 G4:1 A4:1 F4:1 | G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 | F4:1 E4:1 F4:2 |
            C5:1.5 Bb4:.5 A4:1 G4:1 | F4:1 G4:1 A4:1 F4:1 | G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 | F4:1 E4:1 F4:2 |
            G4:1.5 A4:.5 Bb4:1 G4:1 | A4:1.5 Bb4:.5 C5:1 G4:1 | A4:.5 B4:.5 C5:1 D5:.5 E5:.5 F5:1 | E5:1 D5:1 C5:2 |
            C5:1.5 Bb4:.5 A4:1 G4:1 | F4:1 G4:1 A4:1 F4:1 | D5:.5 D5:.5 D5:.5 D5:.5 C5:1.5 Bb4:.5 | A4:1 G4:1 F4:2`,
        chords: 'F F C/F C/F F F C/F C/F C F F/Dm G/C F F Bb/F C/F',
    },
];
const PROGRAM = [['stille', 0], ['tannenbaum', 0], ['wish', 1], ['joy', 1], ['herbei', 1], ['jingle', 2], ['deck', 2]];

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = name => { const m = name.match(/^([A-G])(b|#)?(\d)$/); return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === 'b' ? -1 : m[2] === '#' ? 1 : 0); };
const freq = m => 440 * 2 ** ((m - 69) / 12);

function parseSong(song) {
    const bars = song.melody.split('|').map(b => b.trim().split(/\s+/).map(tok => {
        const [p, d] = tok.split(':');
        return { midi: p === 'r' ? null : midi(p), beats: +d };
    }));
    const first = bars[0].reduce((a, n) => a + n.beats, 0);
    const pickup = first < song.bar ? first : 0;
    const chords = song.chords.split(/\s+/).map(c => c.split('/').map(name => {
        const minor = name.endsWith('m'), root = 48 + SEMI[name[0]] + (name[1] === 'b' ? -1 : 0);
        return [root, root + (minor ? 3 : 4), root + 7];
    }));
    return { bars, pickup, chords, beats: chords.length * song.bar };
}

// Notes to play ({t, lane, midi, end?, gold}) and the accompaniment events ({t, midi, dur, vol, kind}), in seconds.
function buildChart(song, level, tempo = 1) {
    const { bars, pickup, chords, beats } = parseSong(song);
    const spb = 60 / (song.bpm * LEVELS[level].speed * tempo);
    const melody = [];
    for (let pass = 0; pass < song.times; pass++) {
        let b = pass * beats;
        for (const n of bars.flat()) {
            if (n.midi !== null) melody.push({ b, beats: n.beats, midi: n.midi });
            b += n.beats;
        }
    }
    // lanes follow the pitch: split the song's pitches into four groups, neighbours in one group move sideways
    const pitches = [...new Set(melody.map(n => n.midi))].sort((a, b) => a - b);
    let prev = null;
    for (const n of melody) {
        let lane = Math.min(LANES - 1, Math.floor(pitches.indexOf(n.midi) / pitches.length * LANES));
        if (prev && prev.midi === n.midi) lane = prev.lane;
        else if (prev && prev.lane === lane) lane = Math.max(0, Math.min(LANES - 1, lane + Math.sign(n.midi - prev.midi)));
        n.lane = lane;
        prev = n;
    }
    const notes = [], back = [];
    const frac = x => Math.abs(x - Math.round(x)) > 0.01;
    for (const n of melody) {
        const inBar = (((n.b - pickup) % song.bar) + song.bar) % song.bar;
        const t = n.b * spb, dur = n.beats * spb;
        // easy: leave out the quick notes between the beats, the choir plays them
        if (level === 0 && (frac(inBar) || (notes.length && t - notes[notes.length - 1].t < 0.4))) {
            back.push({ t, midi: n.midi + 12, dur: Math.min(dur, 0.5), vol: 0.05, kind: 'bell' });
            continue;
        }
        const note = { t, lane: n.lane, midi: n.midi };
        const chord = chords[Math.max(0, Math.floor((n.b - pickup) / song.bar)) % chords.length][0];
        if (dur >= HOLD_MIN) note.end = t + dur - Math.min(0.35, dur * 0.25);
        notes.push(note);
        if (level < 2) continue;
        if (inBar < 0.01 && n.beats >= 1 && n.b >= pickup) notes.push({ t, lane: (n.lane + 2) % LANES, midi: chord[2] + 12 });
        if (n.beats >= 2) notes.push({ t: t + spb, lane: (n.lane + (n.lane < 2 ? 1 : 3)) % LANES, midi: chord[1] + 12 });
    }
    notes.sort((a, b) => a.t - b.t || a.lane - b.lane);
    notes.forEach((n, i) => { n.gold = i % 17 === 12; });

    const total = beats * song.times;
    for (let b = 0; b < total; b++) {
        const bar = Math.floor(b / song.bar), pos = b % song.bar, half = chords[bar % chords.length];
        const c = half[half.length > 1 && pos >= song.bar / 2 ? 1 : 0];
        const t = (pickup + b) * spb;
        if (song.bar === 6) back.push({ t, midi: c[pos % 3] + (pos === 0 ? -12 : 0), dur: spb * 2, vol: pos % 3 ? 0.035 : 0.06, kind: 'pad' });
        else if (pos === 0 || (song.bar === 4 && pos === 2)) back.push({ t, midi: c[pos ? 2 : 0] - 12, dur: spb * 1.4, vol: 0.09, kind: 'pad' });
        else for (const m of c) back.push({ t, midi: m, dur: spb * 0.8, vol: 0.028, kind: 'pad' });
        if (song.bar !== 6) back.push({ t, dur: 0.05, vol: pos ? 0.03 : 0.05, kind: 'shake' });
    }
    // count-in
    for (let i = song.bar === 6 ? 3 : song.bar; i > 0; i--) back.push({ t: (pickup - i) * spb, midi: 84, dur: 0.08, vol: 0.05, kind: 'bell' });
    back.sort((a, b) => a.t - b.t);
    return { notes, back, spb, pickup, length: total * spb + 0.6, fall: LEVELS[level].fall };
}

// ---------- game state and rules ----------
const game = {
    state: 'title', mode: 'concert', stage: 0, score: 0, combo: 0, maxCombo: 0, mood: 70, chart: null, song: null, level: 0,
    next: 0, backIdx: 0, t: -3, t0: 0, holds: [null, null, null, null], songStats: null, pops: [], swing: [0, 0, 0, 0], glow: [0, 0, 0, 0], sparks: [], errSum: 0, errN: 0, betweenT: 0, songs: 0,
};
let best = store.get('gloeggli.best', 0);
let offset = store.get('gloeggli.offset', 0);        // seconds, from the player's own average error
let practiceLevel = store.get('gloeggli.level', 1);
const stars = store.get('gloeggli.stars', {});

const multiplier = () => (game.combo >= 50 ? 4 : game.combo >= 25 ? 3 : game.combo >= 10 ? 2 : 1);
const laneX = i => LANE_X0 + (i + 0.5) * LANE_W;

function loadSong(id, level, tempo = 1) {
    game.song = SONGS.find(s => s.id === id);
    game.level = level;
    game.chart = buildChart(game.song, level, tempo);
    Object.assign(game, { next: 0, backIdx: 0, holds: [null, null, null, null], songStats: { perfect: 0, good: 0, okay: 0, miss: 0 }, pops: [] });
    game.lead = Math.max(2.8, 0.6 - Math.min(0, game.chart.back[0].t));
    game.t = -game.lead;
}

function pop(lane, text, color) { game.pops.push({ lane, text, color, a: 1 }); }

// The audience gets more demanding with every song of the concert
function changeMood(d) {
    d *= d > 0 ? 1 / (1 + game.stage * 0.12) : 0.75 + game.stage * 0.13;
    game.mood = Math.max(0, Math.min(100, game.mood + d));
}

function breakCombo() {
    if (game.combo >= 10) pop(1.5, 'Serie verbii', '#90a4ae');
    game.combo = 0;
}

function press(lane, t) {
    if (game.state !== 'play') return;
    game.glow[lane] = 1;
    const { notes } = game.chart;
    let hit = null;
    for (let i = game.next; i < notes.length && notes[i].t <= t + OKAY; i++) {
        if (!notes[i].done && notes[i].lane === lane && Math.abs(notes[i].t - t) <= OKAY) { hit = notes[i]; break; }
    }
    if (!hit) {
        // tapping around before the first note is free
        if (t > notes[0].t - 0.5 && t < notes[notes.length - 1].t) { changeMood(-2); breakCombo(); }
        Sound.note(150, 0, 0.09, 0.06, 'triangle');
        return;
    }
    const err = t - hit.t, a = Math.abs(err);
    hit.done = true;
    game.errSum += err; game.errN++;
    game.combo++;
    game.maxCombo = Math.max(game.maxCombo, game.combo);
    const [kind, pts, mood, text, color] = a <= PERFECT ? ['perfect', 300, 2, 'Perfekt!', '#ffd54f'] : a <= GOOD ? ['good', 200, 1.2, 'Guet', '#69f0ae'] : ['okay', 100, 0.3, err < 0 ? 'Z früeh' : 'Z spot', '#b3e5fc'];
    game.songStats[kind]++;
    game.score += pts * multiplier() + (hit.gold ? 1000 : 0);
    changeMood(mood + (hit.gold ? 5 : 0));
    pop(lane, hit.gold ? '⭐ +1000' : text, color);
    game.swing[lane] = 1;
    for (let i = 0; i < (hit.gold ? 18 : a <= PERFECT ? 9 : 4); i++) {
        const w = Math.random() * Math.PI * 2, v = 60 + Math.random() * 150;
        game.sparks.push({ x: laneX(lane), y: HIT_Y, vx: Math.cos(w) * v, vy: Math.sin(w) * v - 60, a: 1, c: hit.gold ? '#ffd54f' : COLORS[lane] });
    }
    if (hit.end) game.holds[lane] = hit;
    Sound.bell(freq(hit.midi + 12), 0, hit.end ? hit.end - hit.t + 0.4 : 0.5, 0.16);
}

function release(lane, t) {
    const h = game.holds[lane];
    if (!h) return;
    game.holds[lane] = null;
    if (t >= h.end - 0.2) holdDone(lane);
    else { h.broken = true; pop(lane, 'Z churz', '#90a4ae'); }
}

function holdDone(lane) {
    game.score += 200 * multiplier();
    changeMood(1);
    pop(lane, '+' + 200 * multiplier(), '#fff59d');
}

// Missed notes, finished holds, end of song. Returns 'end', 'sleep' or undefined.
function advance(t) {
    const { notes, length } = game.chart;
    for (let i = game.next; i < notes.length && notes[i].t < t - OKAY; i++) {
        const n = notes[i];
        if (n.done) continue;
        n.done = n.missed = true;
        game.songStats.miss++;
        changeMood(-5);
        breakCombo();
        pop(n.lane, 'Verpasst', '#ff8a80');
    }
    while (game.next < notes.length && notes[game.next].done) game.next++;
    game.holds.forEach((h, lane) => { if (h && t >= h.end) { game.holds[lane] = null; holdDone(lane); } });
    if (game.mode === 'concert' && game.mood <= 0) return 'sleep';
    if (t >= length) return 'end';
}

function accuracy(s = game.songStats) {
    const n = s.perfect + s.good + s.okay + s.miss;
    return n ? (s.perfect + s.good * 0.75 + s.okay * 0.4) / n : 0;
}
const starCount = acc => (acc >= 0.9 ? 3 : acc >= 0.72 ? 2 : acc >= 0.5 ? 1 : 0);

// ---------- clock and accompaniment ----------
const now = () => performance.now() / 1000;
let audioOff = null, shakeBuf = null;

const latency = () => (Sound.muted || !Sound.ctx ? 0 : Math.min(0.3, Sound.ctx.outputLatency || Sound.ctx.baseLatency || 0));
// Song position as the player hears it, at a performance.now() time in seconds
const heardAt = p => p - game.t0 - latency() - offset;

function startClock(t) { game.t0 = now() - t; audioOff = null; }

function shake(at, vol) {
    const ctx = Sound.ctx;
    if (!shakeBuf) {
        shakeBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate);
        const d = shakeBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    }
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass';
    f.frequency.value = 6000;
    g.gain.value = vol;
    src.buffer = shakeBuf;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(at);
}

function scheduleBack() {
    const { back } = game.chart, ctx = Sound.ctx, p = now(), pos = p - game.t0;
    const running = ctx && ctx.state === 'running';
    if (running) {
        const d = ctx.currentTime - p;
        audioOff = audioOff === null || Math.abs(d - audioOff) > 0.08 ? d : audioOff + (d - audioOff) * 0.05;
    }
    while (game.backIdx < back.length && back[game.backIdx].t < pos + 0.2) {
        const e = back[game.backIdx++];
        if (!running || Sound.muted || e.t < pos - 0.05) continue;
        const start = Math.max(0, e.t + game.t0 + audioOff - ctx.currentTime);
        if (e.kind === 'shake') shake(ctx.currentTime + start, e.vol);
        else if (e.kind === 'bell') Sound.bell(freq(e.midi), start, e.dur, e.vol);
        else Sound.note(freq(e.midi), start, e.dur, e.vol, 'triangle');
    }
}

function applause(strength) {
    for (let i = 0; i < 5 + strength * 5; i++) setTimeout(() => Sound.noise(0.09, 0.05 + Math.random() * 0.06, 2500), Math.random() * 1500);
}

// ---------- flow ----------
function resetRun(mode) {
    Sound.unlock();
    Object.assign(game, { mode, score: 0, combo: 0, maxCombo: 0, mood: 70, stage: 0, songs: 0, errSum: 0, errN: 0, sparks: [], state: 'play' });
    pointers.clear();
    heldKeys.clear();
}

function startStage() {
    const round = Math.floor(game.stage / PROGRAM.length), [id, level] = PROGRAM[game.stage % PROGRAM.length];
    // encores: everything wild and a bit faster each round
    loadSong(id, round ? 2 : level, 1 + round * 0.08);
    game.state = 'play';
    startClock(game.t);
    updateHud();
}

function newConcert() {
    resetRun('concert');
    startStage();
    showOverlay(null);
}

function newPractice(id) {
    resetRun('practice');
    loadSong(id, practiceLevel);
    startClock(game.t);
    showOverlay(null);
    updateHud();
}

function songEnd() {
    const acc = accuracy();
    game.songs++;
    if (game.mode === 'practice') {
        const key = `${game.song.id}.${game.level}`;
        stars[key] = Math.max(stars[key] || 0, starCount(acc));
        store.set('gloeggli.stars', stars);
        applause(starCount(acc));
        return gameOver();
    }
    game.bonus = Math.round(acc * 50) * 100;
    game.score += game.bonus;
    changeMood(25);
    game.state = 'between';
    game.betweenT = 3.6;
    applause(starCount(acc));
    updateHud();
}

function gameOver(asleep) {
    game.state = 'over';
    const practice = game.mode === 'practice', acc = accuracy(), n = starCount(acc);
    $('overTitle').textContent = practice ? game.song.name : 'S Publikum schlaft 😴';
    $('overScore').textContent = practice ? '⭐'.repeat(n) + '☆'.repeat(3 - n) : fmt(game.score);
    $('overText').textContent = practice
        ? `${Math.round(acc * 100)} % troffe · längschti Serie ${game.maxCombo} · ${fmt(game.score)} Pünkt`
        : `${game.songs === 1 ? '1 Lied' : game.songs + ' Lieder'} gspielt · längschti Serie ${game.maxCombo}`;
    const avg = game.errN >= 20 ? game.errSum / game.errN : 0;
    $('offsetBtn').hidden = Math.abs(avg) < 0.025;
    $('offsetBtn').textContent = `Du bisch im Schnitt ${Math.round(Math.abs(avg) * 1000)} ms z ${avg > 0 ? 'spot' : 'früeh'} – Takt aapasse`;
    $('offsetBtn').disabled = false;
    $('overScores').hidden = practice;
    if (!practice) {
        if (game.score > best) { best = game.score; store.set('gloeggli.best', best); }
        Kit.Scores.show($('overScores'), 'gloeggli-konzert', game.score, game.stage + 1);
    }
    if (asleep) { Sound.sad(); vibrate([40, 40, 80]); }
    updateHud();
    showOverlay($('overOverlay'));
}

function pause() {
    if (game.state !== 'play' && game.state !== 'between') return;
    game.paused = game.state;
    game.pausedAt = now() - game.t0;
    game.state = 'pause';
    game.holds.fill(null);
    pointers.clear();
    heldKeys.clear();
    showOverlay($('pauseOverlay'));
}

function resume() {
    if (game.state !== 'pause') return;
    Sound.unlock();
    game.state = game.paused;
    startClock(game.pausedAt - (game.paused === 'play' ? 1.2 : 0));     // a short run-up back into the song
    showOverlay(null);
}

function showMenu() { game.state = 'title'; showOverlay($('titleOverlay')); }

function showPractice() {
    game.state = 'title';
    document.querySelectorAll('#levelSeg button').forEach(b => b.classList.toggle('on', +b.dataset.level === practiceLevel));
    const list = $('songList');
    list.textContent = '';
    for (const s of SONGS) {
        const b = document.createElement('button'), a = document.createElement('span'), c = document.createElement('span');
        const n = stars[`${s.id}.${practiceLevel}`] || 0;
        a.textContent = s.name;
        c.className = 'stars';
        c.textContent = '★'.repeat(n) + '☆'.repeat(3 - n);
        b.append(a, c);
        b.addEventListener('click', () => newPractice(s.id));
        list.appendChild(b);
    }
    showOverlay($('practiceOverlay'));
}

function updateHud() {
    $('hudScore').textContent = fmt(game.score);
    $('hudCombo').textContent = game.combo + (multiplier() > 1 ? ` ×${multiplier()}` : '');
    $('hudSong').textContent = game.mode === 'practice' ? '🎼' : game.stage + 1;
    $('hudBest').textContent = fmt(Math.max(best, game.mode === 'concert' ? game.score : 0));
}

// ---------- input ----------
const canvas = $('game'), stage = $('stage'), g = canvas.getContext('2d');
let view = { k: 1, scale: 1 };
const pointers = new Map(), heldKeys = new Set();
const stamp = e => { const p = e.timeStamp / 1000, n = now(); return Math.abs(n - p) < 0.5 ? p : n; };   // old iOS stamps differently

canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const lane = Math.max(0, Math.min(LANES - 1, Math.floor(((e.clientX - r.left) / r.width * W - LANE_X0) / LANE_W)));
    pointers.set(e.pointerId, lane);
    press(lane, heardAt(stamp(e)));
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, e => {
    if (!pointers.has(e.pointerId)) return;
    const lane = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (game.state === 'play') release(lane, heardAt(stamp(e)));
});
canvas.addEventListener('contextmenu', e => e.preventDefault());

document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyP' || e.code === 'Escape') { if (!e.repeat) (game.state === 'pause' ? resume : pause)(); return; }
    const lane = KEYS[e.code];
    if (lane === undefined || game.state !== 'play') return;
    e.preventDefault();
    if (e.repeat || heldKeys.has(e.code)) return;
    Sound.unlock();
    heldKeys.add(e.code);
    press(lane, heardAt(stamp(e)));
});
document.addEventListener('keyup', e => {
    if (heldKeys.delete(e.code) && game.state === 'play') release(KEYS[e.code], heardAt(stamp(e)));
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

$('playBtn').addEventListener('click', newConcert);
$('practiceBtn').addEventListener('click', showPractice);
$('backBtn').addEventListener('click', showMenu);
$('menuBtn').addEventListener('click', () => (game.mode === 'practice' ? showPractice() : showMenu()));
$('againBtn').addEventListener('click', () => (game.mode === 'practice' ? newPractice(game.song.id) : newConcert()));
$('pauseBtn').addEventListener('click', () => (game.state === 'pause' ? resume() : pause()));
$('resumeBtn').addEventListener('click', resume);
$('quitBtn').addEventListener('click', () => (game.mode === 'practice' ? showPractice() : gameOver()));
$('offsetBtn').addEventListener('click', () => {
    offset = Math.max(-0.3, Math.min(0.3, offset + game.errSum / game.errN));
    store.set('gloeggli.offset', offset);
    $('offsetBtn').textContent = '✓ Aapasst';
    $('offsetBtn').disabled = true;
});
document.querySelectorAll('#levelSeg button').forEach(b => b.addEventListener('click', () => {
    practiceLevel = +b.dataset.level;
    store.set('gloeggli.level', practiceLevel);
    showPractice();
}));

// ---------- drawing ----------
const AUDIENCE = ['🐑', '👵', '🎅', '👼', '⛄', '🧒', '🦌'];
const snow = Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 1.8, v: 14 + Math.random() * 22 }));

function text(s, x, y, size, color, weight = 700) {
    g.font = `${weight} ${size}px Fredoka, system-ui, sans-serif`;
    g.fillStyle = color;
    g.fillText(s, x, y);
}

function drawBell(x, y, s, color, angle) {
    g.save();
    g.translate(x, y - 26 * s);
    g.rotate(angle);
    g.scale(s, s);
    g.fillStyle = '#5d4037';
    g.beginPath(); g.arc(Math.sin(-angle * 2) * 6, 49, 6, 0, 7); g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-7, 2);
    g.bezierCurveTo(-24, 8, -20, 30, -31, 44);
    g.quadraticCurveTo(0, 52, 31, 44);
    g.bezierCurveTo(20, 30, 24, 8, 7, 2);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.ellipse(-10, 22, 4, 13, 0.25, 0, 7); g.fill();
    g.strokeStyle = '#ffd54f';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(-26, 37); g.quadraticCurveTo(0, 44, 26, 37); g.stroke();
    g.beginPath(); g.arc(0, -2, 5, 0, 7); g.stroke();
    g.restore();
}

function drawBauble(x, y, r, color, gold) {
    g.fillStyle = gold ? '#ffd54f' : color;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = '#fff';
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.18, -0.6, 0, 7); g.fill();
    if (gold) text('★', x, y + 1, 20, '#8d5a00');
}

function render(dt) {
    g.setTransform(view.k, 0, 0, view.k, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b2a63'); bg.addColorStop(0.6, '#0d1738'); bg.addColorStop(1, '#1c1330');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.5)';
    for (const s of snow) {
        s.y += s.v * dt;
        if (s.y > H) { s.y = -4; s.x = Math.random() * W; }
        g.beginPath(); g.arc(s.x + Math.sin(s.y / 40) * 6, s.y, s.r, 0, 7); g.fill();
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    const { chart, t } = game;
    const beat = chart ? (t / chart.spb - chart.pickup) : 0;

    // audience: the worse the mood, the more of them sleep
    const awake = Math.ceil(game.mood / 100 * AUDIENCE.length);
    AUDIENCE.forEach((a, i) => {
        const up = i < awake, x = 45 + i * 55;
        const y = 40 - (up && game.state === 'play' ? Math.abs(Math.sin((beat + i % 2) * Math.PI / 2)) * 7 : 0);
        g.globalAlpha = up ? 1 : 0.4;
        g.font = '30px sans-serif';
        g.fillStyle = '#fff';
        g.fillText(a, x, y);
        if (!up) { g.font = '14px sans-serif'; g.fillText('💤', x + 15, 22); }
        g.globalAlpha = 1;
    });
    const mw = W - 60;
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.beginPath(); g.roundRect(30, 68, mw, 10, 5); g.fill();
    g.fillStyle = game.mood > 55 ? '#69f0ae' : game.mood > 25 ? '#ffd54f' : '#ff5252';
    if (game.mood > 1) { g.beginPath(); g.roundRect(30, 68, Math.max(10, mw * game.mood / 100), 10, 5); g.fill(); }
    if (game.song) text(game.song.name, W / 2, 96, 15, '#cfd8dc', 600);

    for (let i = 0; i < LANES; i++) {
        const x = LANE_X0 + i * LANE_W;
        g.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.08)';
        g.fillRect(x, TOP_Y, LANE_W, H - TOP_Y);
        if (game.glow[i] > 0.02) {
            const gl = g.createLinearGradient(0, HIT_Y - 220, 0, HIT_Y);
            gl.addColorStop(0, 'rgba(255,255,255,0)'); gl.addColorStop(1, COLORS[i]);
            g.globalAlpha = game.glow[i] * 0.5;
            g.fillStyle = gl;
            g.fillRect(x, HIT_Y - 220, LANE_W, 220);
            g.globalAlpha = 1;
        }
    }
    g.fillStyle = 'rgba(255,213,79,0.55)';
    g.fillRect(LANE_X0, HIT_Y - 1.5, LANES * LANE_W, 3);
    for (let i = 0; i < LANES; i++) {
        drawBell(laneX(i), HIT_Y, 1.05, COLORS[i], Math.sin(game.swing[i] * 14) * game.swing[i] * 0.45);
        if (!document.body.classList.contains('touch')) text(KEY_LABELS[i], laneX(i), H - 34, 18, 'rgba(255,255,255,0.6)');
    }

    if (chart && game.state !== 'title' && game.state !== 'over') {
        const yAt = nt => HIT_Y - (nt - t) / chart.fall * (HIT_Y - TOP_Y);
        g.save();
        g.beginPath(); g.rect(0, TOP_Y, W, H - TOP_Y); g.clip();
        for (let i = 0; i < chart.notes.length; i++) {
            const n = chart.notes[i];
            if (n.t > t + chart.fall + 0.1) break;
            const holding = game.holds[n.lane] === n;
            if (n.end && !n.missed && !n.broken && n.end > t && (!n.done || holding)) {
                const y0 = holding ? HIT_Y : yAt(n.t), y1 = yAt(n.end);
                g.globalAlpha = holding ? 0.9 : 0.55;
                g.fillStyle = COLORS[n.lane];
                g.beginPath(); g.roundRect(laneX(n.lane) - 11, y1, 22, Math.max(1, y0 - y1), 11); g.fill();
                g.globalAlpha = 1;
                if (holding) drawBauble(laneX(n.lane), HIT_Y, 21, COLORS[n.lane], n.gold);
            }
            if (!n.done) drawBauble(laneX(n.lane), yAt(n.t), 21, COLORS[n.lane], n.gold);
        }
        g.restore();
    }

    for (const s of game.sparks) {
        s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 420 * dt; s.a -= dt * 2;
        g.globalAlpha = Math.max(0, s.a);
        g.fillStyle = s.c;
        g.beginPath(); g.arc(s.x, s.y, 3, 0, 7); g.fill();
    }
    game.sparks = game.sparks.filter(s => s.a > 0);
    for (const p of game.pops) {
        p.a -= dt * 1.7;
        g.globalAlpha = Math.max(0, Math.min(1, p.a * 1.6));
        text(p.text, laneX(p.lane), HIT_Y - 62 - (1 - p.a) * 34, 18, p.color);
    }
    game.pops = game.pops.filter(p => p.a > 0);
    g.globalAlpha = 1;

    if (game.state === 'play' && t < -0.4) {
        g.globalAlpha = Math.min(1, (-0.4 - t) * 4);
        g.fillStyle = 'rgba(8,16,40,0.88)';
        g.beginPath(); g.roundRect(LANE_X0, 204, LANES * LANE_W, 120, 16); g.fill();
        text(game.mode === 'practice' ? 'Üebe' : `${game.stage + 1}. Lied`, W / 2, 230, 22, '#b3e5fc');
        text(game.song.name, W / 2, 266, game.song.name.length > 22 ? 23 : 32, '#ffd54f');
        text(LEVELS[game.level].name, W / 2, 300, 18, '#cfd8dc', 600);
        g.globalAlpha = 1;
    }
    if (game.state === 'between') {
        const n = starCount(accuracy());
        text('👏 Bravo!', W / 2, 235, 38, '#ffd54f');
        text('⭐'.repeat(n) || '🎵', W / 2, 285, 32, '#fff');
        text(`${Math.round(accuracy() * 100)} % troffe · +${fmt(game.bonus)}`, W / 2, 328, 20, '#fff', 600);
    }
    if (game.combo >= 10 && game.state === 'play') text(`${game.combo} · ×${multiplier()}`, W / 2, 150, 24, 'rgba(255,213,79,0.85)');
}

let last = 0, hudKey = '';
function frame(ms) {
    const dt = Math.min(0.05, (ms - last) / 1000 || 0);
    last = ms;
    for (let i = 0; i < LANES; i++) {
        game.swing[i] = Math.max(0, game.swing[i] - dt * 1.6);
        game.glow[i] = game.holds[i] ? 0.8 : Math.max(0, game.glow[i] - dt * 5);
    }
    if (game.state === 'play') {
        scheduleBack();
        game.t = heardAt(now());
        const end = advance(game.t);
        if (end === 'sleep') gameOver(true);
        else if (end === 'end') songEnd();
        const key = game.score + '/' + game.combo;
        if (key !== hudKey) { hudKey = key; updateHud(); }
    } else if (game.state === 'between') {
        game.betweenT -= dt;
        if (game.betweenT <= 0) { game.stage++; startStage(); }
    }
    render(dt);
    requestAnimationFrame(frame);
}

function resize() { view = Kit.fitCanvas(canvas, stage, W, H); }
addEventListener('resize', resize);
Kit.init();
if (Kit.isTouch()) { document.body.classList.add('touch'); $('hint').textContent = 'Tipp uf d Glöggli – am beschte mit zwei Düüme und mit Ton'; }
resize();
updateHud();
requestAnimationFrame(frame);
