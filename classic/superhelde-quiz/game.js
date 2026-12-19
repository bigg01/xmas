// Superhelde-Quiz – 10 random superhero trivia questions per round, 15 s each.
// Points: 100 + 10 per second left, streak bonus from 3 right answers in a row; one 50:50 joker per round.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const ROUND = 10, TIME = 15;

// [question, right answer, ...wrong answers] in three levels; every round mixes all of them
const EASY = [
    ['Vo welem Planet chunnt de Superman?', 'Krypton', 'Mars', 'Vulkan', 'Asgard'],
    ['I welere Stadt isch de Batman underwägs?', 'Gotham City', 'Metropolis', 'Star City', 'Central City'],
    ['Wie heisst de Spider-Man im normale Läbe?', 'Peter Parker', 'Bruce Wayne', 'Clark Kent', 'Tony Stark'],
    ['Wer steckt im Iron-Man-Aazug?', 'Tony Stark', 'Steve Rogers', 'Bruce Banner', 'Peter Quill'],
    ['Wie heisst de Hammer vom Thor?', 'Mjölnir', 'Excalibur', 'Gungnir', 'Durendal'],
    ['Uf welere Insle isch d Wonder Woman ufgwachse?', 'Themyscira', 'Atlantis', 'Avalon', 'Genosha'],
    ['Vo welem Land isch de Black Panther König?', 'Wakanda', 'Latveria', 'Sokovia', 'Genosha'],
    ['Wer verwandlet sich i de Hulk?', 'Bruce Banner', 'Bruce Wayne', 'Barry Allen', 'Scott Lang'],
    ['Us welem Metall isch de Schild vom Captain America?', 'Vibranium', 'Adamantium', 'Titan', 'Kryptonit'],
    ['Us welem Metall sind d Chralle vom Wolverine?', 'Adamantium', 'Vibranium', 'Stahl', 'Gold'],
    ['Was macht de Superman schwach?', 'Kryptonit', 'Silber', 'Chnobli', 'Wasser'],
    ['Was isch d Superchraft vom Flash?', 'Superschnälligkeit', 'Unsichtbarkeit', 'Gedanke läse', 'Flüüge'],
    ['Vo welem Unterwasser-Riich isch de Aquaman König?', 'Atlantis', 'Wakanda', 'Asgard', 'Krypton'],
    ['Wie heisst de Butler vom Batman?', 'Alfred', 'James', 'Sebastian', 'Albert'],
    ['I welere Stadt wohnt de Spider-Man?', 'New York', 'Chicago', 'Los Angeles', 'Gotham City'],
    ['Welli Heldegruppe füehrt de Professor X?', 'X-Men', 'Avengers', 'Justice League', 'Fantastic Four'],
    ['Bi welere Zitig schaffet de Clark Kent?', 'Daily Planet', 'Daily Bugle', 'Gotham Gazette', 'Metro News'],
    ['Wie heisst de Brüeder vom Thor?', 'Loki', 'Odin', 'Heimdall', 'Balder'],
    ['Wie heisst de Captain America im normale Läbe?', 'Steve Rogers', 'Sam Wilson', 'Clint Barton', 'Nick Fury'],
    ['Was cha de Ant-Man?', 'Schrumpfe', 'Flüüge', 'Füür spöie', 'Zaubere'],
    ['Wie heisst de Clown-Gegner vom Batman?', 'Joker', 'Riddler', 'Pinguin', 'Bane'],
    ['Wie heisst d Tante vom Spider-Man?', 'May', 'Martha', 'Mary', 'Margret'],
    ['Was für es Lasso hät d Wonder Woman?', 'S Lasso vo de Wahrheit', 'S Lasso vo de Ziit', 'S Füür-Lasso', 'S Iis-Lasso'],
    ['Vo welem Held isch de Robin de Partner?', 'Batman', 'Superman', 'Flash', 'Green Arrow'],
    ['Weli Farb hät de Hulk normalerwiis?', 'Grüen', 'Blau', 'Rot', 'Violett'],
    ['Weli Held chunnt us Asgard?', 'Thor', 'Vision', 'Hawkeye', 'Falcon'],
    ['Was isch bim Daredevil speziell?', 'Er isch blind', 'Er isch unsichtbar', 'Er cha flüüge', 'Er isch es Ross'],
    ['Was cha de Deadpool bsunders guet?', 'Sich sälber heile', 'Flüüge', 'Wätter mache', 'Schrumpfe'],
    ['Was cha de Magneto beherrsche?', 'Metall', 'Füür', 'Wasser', 'Tier'],
    ['Wie heisst s Gheimversteck vom Batman?', 'D Bathöhli', 'D Festig vo de Einsamkeit', 'De Stark Tower', 'S Sanctum'],
    ['Wie heisst d Wonder Woman im normale Läbe?', 'Diana Prince', 'Lois Lane', 'Kara Danvers', 'Selina Kyle'],
];
const MEDIUM = [
    ['Für welli Zitig fotografiert de Peter Parker?', 'Daily Bugle', 'Daily Planet', 'New York Post', 'Central Times'],
    ['Wie heisst d Black Widow mit richtigem Name?', 'Natasha Romanoff', 'Wanda Maximoff', 'Carol Danvers', 'Jean Grey'],
    ['Was isch de Doctor Strange gsi, bevor er zauberet hät?', 'Chirurg', 'Pilot', 'Polizist', 'Lehrer'],
    ['Woher hät de Green Lantern sini Chraft?', 'Us emne Ring', 'Us emne Hammer', 'Us ere Spinne', 'Us emne Umhang'],
    ['Wie heisst de Superman uf Kryptonisch?', 'Kal-El', 'Jor-El', 'Zod', 'Bizarro'],
    ['Wie heisst de Computer-Helfer vom Iron Man i de Film?', 'J.A.R.V.I.S.', 'HAL', 'K.I.T.T.', 'R2-D2'],
    ['Was cha d Storm vo de X-Men stüüre?', 'S Wätter', 'Metall', 'D Ziit', 'Pflanze'],
    ['Weles Wort verwandlet de Billy Batson in en Superheld?', 'Shazam', 'Abrakadabra', 'Simsalabim', 'Hokuspokus'],
    ['Wie heisst d Catwoman mit richtigem Name?', 'Selina Kyle', 'Harley Quinn', 'Pamela Isley', 'Barbara Gordon'],
    ['Wie heisst de Black Panther mit richtigem Name?', 'T’Challa', 'M’Baku', 'N’Jadaka', 'Shuri'],
    ['Wie heisst d Captain Marvel mit richtigem Name?', 'Carol Danvers', 'Kamala Khan', 'Natasha Romanoff', 'Diana Prince'],
    ['Wie heisst de Planet vom He-Man?', 'Eternia', 'Etheria', 'Krypton', 'Arcadia'],
    ['Wie heisst de He-Man im normale Läbe?', 'Prinz Adam', 'Prinz Eric', 'Prinz Leo', 'Prinz Duncan'],
    ['Wie heisst de Erzfeind vom He-Man?', 'Skeletor', 'Hordak', 'Beast Man', 'Trap Jaw'],
    ['Weli Burg beschützt de He-Man?', 'Castle Grayskull', 'Snake Mountain', 'Viper Tower', 'Bright Moon'],
    ['Wie heisst de grüen Tiger, wo de He-Man reitet?', 'Battle Cat', 'Panthor', 'Swift Wind', 'Stridor'],
    ['Wo hät de Skeletor sis Versteck?', 'Snake Mountain', 'Castle Grayskull', 'Fright Zone', 'Bright Moon'],
    ['Wie heisst de chli, schwebend Zauberer bim He-Man?', 'Orko', 'Gwildor', 'Roboto', 'Moss Man'],
    ['Was rüeft de Prinz Adam, bevor er zum He-Man wird?', 'Bi de Chraft vo Grayskull!', 'Avengers, sammle!', 'Shazam!', 'Hulk zerschmettere!'],
    ['Wie heisst d Zwillingsschwöster vom Prinz Adam?', 'Adora', 'Teela', 'Evil-Lyn', 'Glimmer'],
    ['Weli Infinity-Stei hät de Vision i de Stirn?', 'De Gedankestei', 'De Ziitstei', 'De Seelestei', 'De Machtstei'],
    ['Wievill Infinity-Stei gits?', 'Sächs', 'Vier', 'Füf', 'Sibe'],
    ['I welere Stadt wohnt de Flash (Barry Allen)?', 'Central City', 'Star City', 'Coast City', 'Gotham City'],
    ['Weli Superheld beschützt Star City?', 'Green Arrow', 'Flash', 'Aquaman', 'Cyborg'],
    ['Wie heisst s Versteck vom Superman im ewige Iis?', 'D Festig vo de Einsamkeit', 'D Bathöhli', 'De Watchtower', 'S Sanctum Sanctorum'],
    ['Wie heisst de Vater vom Thor?', 'Odin', 'Loki', 'Heimdall', 'Surtur'],
    ['Weli Adoptivtochter vom Thanos hät grüeni Huut?', 'Gamora', 'Nebula', 'Mantis', 'Proxima Midnight'],
    ['Wie heisst de Waschbär bi de Guardians of the Galaxy?', 'Rocket', 'Groot', 'Drax', 'Yondu'],
    ['Wer regiert Latveria mit ere Metallmaske?', 'Doctor Doom', 'Magneto', 'Ultron', 'Red Skull'],
    ['Weli X-Man schüüsst Laserstrahle us de Auge?', 'Cyclops', 'Beast', 'Iceman', 'Angel'],
    ['Wie heisst de glatzig Erzfeind vom Superman?', 'Lex Luthor', 'Brainiac', 'Darkseid', 'General Zod'],
    ['Wie heisst d Reporterin und Fründin vom Superman?', 'Lois Lane', 'Lana Lang', 'Vicki Vale', 'Iris West'],
    ['Wie heisst de Star-Lord im normale Läbe?', 'Peter Quill', 'Peter Parker', 'Scott Lang', 'Wade Wilson'],
    ['Wie heisst de neu Hammer, eigentlich e Axt, vom Thor i «Infinity War»?', 'Stormbreaker', 'Mjölnir', 'Gungnir', 'Jarnbjorn'],
    ['Wie heisst de erschti Film vom Marvel Cinematic Universe (2008)?', 'Iron Man', 'Der unglaubliche Hulk', 'Thor', 'Captain America'],
    ['Wer hät de Iron Man i de Marvel-Film gspielt?', 'Robert Downey Jr.', 'Chris Evans', 'Mark Ruffalo', 'Jeremy Renner'],
];
const NERD = [
    ['Wie heisst de Battle Cat, wenn er nume en ängstliche Tiger isch?', 'Cringer', 'Panthor', 'Kitty', 'Clawful'],
    ['Wer isch de Waffemeister vo Eternia und Ziehvater vo de Teela?', 'Man-At-Arms', 'King Randor', 'Stratos', 'Ram Man'],
    ['Weli Spielzüüg-Firma hät 1982 d «Masters of the Universe»-Figure usebracht?', 'Mattel', 'Hasbro', 'Kenner', 'Lego'],
    ['Wie heisst d Zauberin, wo em Skeletor dient und ihn gern verrate würd?', 'Evil-Lyn', 'Shadow Weaver', 'Catra', 'Teela'],
    ['I welem Heft isch de Batman 1939 s erschte Mal uftaucht?', 'Detective Comics #27', 'Action Comics #1', 'Amazing Fantasy #15', 'Tales of Suspense #39'],
    ['I welem Heft isch de Spider-Man 1962 s erschte Mal uftaucht?', 'Amazing Fantasy #15', 'Detective Comics #27', 'Fantastic Four #1', 'Strange Tales #110'],
    ['I welem Jahr isch de Superman s erschte Mal erschiene?', '1938', '1929', '1945', '1952'],
    ['Wer hät de Superman erfunde?', 'Jerry Siegel und Joe Shuster', 'Stan Lee und Jack Kirby', 'Bob Kane und Bill Finger', 'Alan Moore und Dave Gibbons'],
    ['Wer hät zäme mit em Steve Ditko de Spider-Man erfunde?', 'Stan Lee', 'Jack Kirby', 'Bob Kane', 'Frank Miller'],
    ['Wie heisst de Wolverine mit sim richtige Geburtsname?', 'James Howlett', 'Logan Summers', 'Victor Creed', 'Scott Howlett'],
    ['Wie heisst de Cyclops mit richtigem Name?', 'Scott Summers', 'Hank McCoy', 'Bobby Drake', 'Warren Worthington'],
    ['Wie heisst de Vater vom Superman uf Krypton?', 'Jor-El', 'Kal-El', 'Zor-El', 'Dru-Zod'],
    ['Vo welem Planet (oder Mond) stammt de Thanos?', 'Titan', 'Xandar', 'Sakaar', 'Hala'],
    ['Wie heisst de Hund vom Superman?', 'Krypto', 'Ace', 'Streaky', 'Comet'],
    ['Wie heisst de schnäll Erzfeind vom Flash im gälbe Aazug?', 'Reverse-Flash', 'Captain Cold', 'Gorilla Grodd', 'Mirror Master'],
    ['Weli Farb hät de Ring vom Sinestro?', 'Gälb', 'Grüen', 'Rot', 'Violett'],
    ['Weli Robin wird spöter zum Nightwing?', 'Dick Grayson', 'Jason Todd', 'Tim Drake', 'Damian Wayne'],
    ['Was isch d Harley Quinn vorher gsi?', 'Psychiaterin im Arkham Asylum', 'Polizistin in Gotham', 'Zirkus-Artistin', 'Reporterin'],
    ['Wie heisst d Frau vom Mister Fantastic?', 'Sue Storm', 'Jean Grey', 'Janet van Dyne', 'Pepper Potts'],
    ['Wer isch de Ghost Rider, wo sini Seel verchauft hät?', 'Johnny Blaze', 'Johnny Storm', 'Matt Murdock', 'Marc Spector'],
    ['Wie heisst de Erfinder vom Batman, wo zäme mit em Bill Finger gschaffet hät?', 'Bob Kane', 'Stan Lee', 'Joe Shuster', 'Will Eisner'],
    ['Was bedütet s Zeiche uf de Bruscht vom Superman uf Kryptonisch?', 'Hoffnig', 'Chraft', 'Friede', 'Familie'],
];
const LEVELS = [
    { list: EASY, n: 3, mult: 1, label: '' },
    { list: MEDIUM, n: 4, mult: 1.5, label: '💪 Schwirig' },
    { list: NERD, n: 3, mult: 2, label: '🤓 Nerd-Frog' },
];

const game = {
    state: 'title', list: [], i: 0, score: 0, right: 0, streak: 0, bestStreak: 0, joker: true,
    left: TIME, timer: 0, locked: false, answers: [],
    best: store.get('superheldeQuiz.best', 0),
};

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}

function newGame() {
    Sound.unlock();
    // per level, prefer questions not seen in the last rounds; easy first, nerd last
    const seen = new Set(store.get('superheldeQuiz.seen', []));
    const list = [];
    for (const [lvl, L] of LEVELS.entries()) {
        const pool = shuffle(L.list.filter(q => !seen.has(q[0]))).concat(shuffle(L.list.filter(q => seen.has(q[0]))));
        for (const q of pool.slice(0, L.n)) list.push({ q, lvl });
    }
    // remember about two rounds' worth so questions do not repeat too soon
    store.set('superheldeQuiz.seen', [...list.map(x => x.q[0]), ...seen].slice(0, 2 * ROUND));
    Object.assign(game, { state: 'play', list, i: 0, score: 0, right: 0, streak: 0, bestStreak: 0, joker: true });
    showOverlay(null);
    ask();
}

function ask() {
    const { q, lvl } = game.list[game.i];
    game.answers = shuffle(q.slice(1).map((text, k) => ({ text, ok: k === 0 })));
    game.left = TIME;
    game.locked = false;
    $('qNum').textContent = `Frog ${game.i + 1} vo ${ROUND}` + (LEVELS[lvl].label ? ` · ${LEVELS[lvl].label}` : '');
    $('card').dataset.lvl = lvl;
    $('question').textContent = q[0];
    const box = $('answers');
    box.textContent = '';
    game.answers.forEach((a, k) => {
        const b = document.createElement('button');
        b.className = 'ans';
        b.innerHTML = `<span class="key">${'ABCD'[k]}</span>`;
        b.appendChild(document.createTextNode(a.text));
        b.addEventListener('click', () => answer(k));
        box.appendChild(b);
    });
    $('jokerBtn').disabled = !game.joker;
    $('card').classList.remove('pop'); void $('card').offsetWidth; $('card').classList.add('pop');
    updateHud();
    clearInterval(game.timer);
    tick();
    game.timer = setInterval(() => { game.left -= 0.1; tick(); if (game.left <= 0) answer(-1); }, 100);
}

function tick() {
    const f = Math.max(0, game.left / TIME);
    $('bar').style.width = f * 100 + '%';
    $('bar').style.background = f > 0.5 ? '#69f0ae' : f > 0.25 ? '#ffd54f' : '#ff5252';
    $('timeLeft').textContent = Math.ceil(Math.max(0, game.left));
}

function answer(k) {
    if (game.locked || game.state !== 'play') return;
    game.locked = true;
    clearInterval(game.timer);
    const btns = [...$('answers').children];
    const okIdx = game.answers.findIndex(a => a.ok);
    btns[okIdx].classList.add('right');
    const good = k === okIdx;
    if (good) {
        game.right++;
        game.streak++;
        game.bestStreak = Math.max(game.bestStreak, game.streak);
        let pts = Math.round((100 + Math.ceil(game.left) * 10) * LEVELS[game.list[game.i].lvl].mult);
        if (game.streak >= 3) pts += 50 * (game.streak - 2);
        game.score += pts;
        flash(`Richtig! +${pts}` + (game.streak >= 3 ? ` 🔥 ${game.streak}er-Serie` : ''), 'good');
        Sound.chime([784, 988, 1175 + Math.min(game.streak, 6) * 60]);
        vibrate(15);
    } else {
        game.streak = 0;
        if (k >= 0) btns[k].classList.add('wrong');
        flash(k < 0 ? 'Ziit abgloffe! ⏰' : 'Leider falsch!', 'bad');
        Sound.note(220, 0, 0.3, 0.1, 'sawtooth', 150);
        vibrate(60);
    }
    updateHud();
    setTimeout(() => { game.i++; if (game.i < ROUND) ask(); else finish(); }, 1400);
}

function joker() {
    if (!game.joker || game.locked || game.state !== 'play') return;
    game.joker = false;
    $('jokerBtn').disabled = true;
    const btns = [...$('answers').children];
    const wrong = shuffle(game.answers.map((a, k) => k).filter(k => !game.answers[k].ok)).slice(0, 2);
    wrong.forEach(k => { btns[k].disabled = true; btns[k].classList.add('gone'); });
    Sound.bell(660, 0, 0.3, 0.1);
}

function flash(text, cls) {
    const el = $('flash');
    el.textContent = text;
    el.className = 'flash show ' + cls;
    clearTimeout(flash.t);
    flash.t = setTimeout(() => { el.className = 'flash'; }, 1200);
}

function finish() {
    game.state = 'over';
    const s = game.score;
    const record = s > 0 && s > game.best;
    if (record) { game.best = s; store.set('superheldeQuiz.best', s); }
    updateHud();
    $('overTitle').textContent = record ? 'Neue Rekord! 🎉' : game.right >= 8 ? 'Superheld! 🦸' : game.right >= 5 ? 'Guet gmacht! 💪' : 'Nomal probiere! 🎄';
    $('overScore').textContent = `${fmt(s)} Pünkt`;
    $('overText').textContent = `${game.right} vo ${ROUND} richtig · längschti Serie ${game.bestStreak}`;
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'superhelde-quiz', s, game.right);
    if (game.right >= 8) Sound.jingle(); else if (game.right < 5) Sound.sad();
}

function updateHud() {
    $('hudScore').textContent = fmt(game.score);
    $('hudRight').textContent = `${game.right}/${ROUND}`;
    $('hudStreak').textContent = game.streak >= 2 ? `🔥 ${game.streak}` : game.streak;
    $('hudBest').textContent = fmt(game.best);
}

// ---------------------------------------------------------------------------
document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (game.state === 'play') {
        const k = 'abcd1234'.indexOf(e.key.toLowerCase());
        if (k >= 0) { const idx = k % 4; if (!$('answers').children[idx]?.disabled) answer(idx); }
        if (e.key === 'j' || e.key === 'J') joker();
    } else if ((e.key === 'Enter' || e.key === ' ') && document.querySelector('.overlay.show #playBtn, .overlay.show #againBtn')) {
        e.preventDefault();
        newGame();
    }
});
$('jokerBtn').addEventListener('click', joker);
$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);

Kit.init();
updateHud();
