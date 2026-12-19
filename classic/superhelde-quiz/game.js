// Superhelden-Quiz – 10 random superhero trivia questions per round, 15 s each.
// Points: 100 + 10 per second left, streak bonus from 3 right answers in a row; one 50:50 joker per round.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const ROUND = 10, TIME = 15;

// [question, right answer, ...wrong answers] in three levels; every round mixes all of them
const EASY = [
    ['Von welchem Planeten stammt Superman?', 'Krypton', 'Mars', 'Vulkan', 'Asgard'],
    ['In welcher Stadt ist Batman unterwegs?', 'Gotham City', 'Metropolis', 'Star City', 'Central City'],
    ['Wie heisst Spider-Man im normalen Leben?', 'Peter Parker', 'Bruce Wayne', 'Clark Kent', 'Tony Stark'],
    ['Wer steckt im Iron-Man-Anzug?', 'Tony Stark', 'Steve Rogers', 'Bruce Banner', 'Peter Quill'],
    ['Wie heisst Thors Hammer?', 'Mjölnir', 'Excalibur', 'Gungnir', 'Durendal'],
    ['Auf welcher Insel ist Wonder Woman aufgewachsen?', 'Themyscira', 'Atlantis', 'Avalon', 'Genosha'],
    ['Von welchem Land ist Black Panther König?', 'Wakanda', 'Latveria', 'Sokovia', 'Genosha'],
    ['Wer verwandelt sich in den Hulk?', 'Bruce Banner', 'Bruce Wayne', 'Barry Allen', 'Scott Lang'],
    ['Aus welchem Metall ist Captain Americas Schild?', 'Vibranium', 'Adamantium', 'Titan', 'Kryptonit'],
    ['Aus welchem Metall sind Wolverines Krallen?', 'Adamantium', 'Vibranium', 'Stahl', 'Gold'],
    ['Was macht Superman schwach?', 'Kryptonit', 'Silber', 'Knoblauch', 'Wasser'],
    ['Was ist die Superkraft von Flash?', 'Supergeschwindigkeit', 'Unsichtbarkeit', 'Gedankenlesen', 'Fliegen'],
    ['Über welches Unterwasserreich herrscht Aquaman?', 'Atlantis', 'Wakanda', 'Asgard', 'Krypton'],
    ['Wie heisst Batmans Butler?', 'Alfred', 'James', 'Sebastian', 'Albert'],
    ['In welcher Stadt wohnt Spider-Man?', 'New York', 'Chicago', 'Los Angeles', 'Gotham City'],
    ['Welche Heldengruppe führt Professor X?', 'X-Men', 'Avengers', 'Justice League', 'Fantastic Four'],
    ['Bei welcher Zeitung arbeitet Clark Kent?', 'Daily Planet', 'Daily Bugle', 'Gotham Gazette', 'Metro News'],
    ['Wie heisst Thors Bruder?', 'Loki', 'Odin', 'Heimdall', 'Balder'],
    ['Wie heisst Captain America im normalen Leben?', 'Steve Rogers', 'Sam Wilson', 'Clint Barton', 'Nick Fury'],
    ['Was kann Ant-Man?', 'Schrumpfen', 'Fliegen', 'Feuer speien', 'Zaubern'],
    ['Wie heisst Batmans Gegenspieler im Clownskostüm?', 'Joker', 'Riddler', 'Pinguin', 'Bane'],
    ['Wie heisst Spider-Mans Tante?', 'May', 'Martha', 'Mary', 'Margret'],
    ['Was für ein Lasso hat Wonder Woman?', 'Das Lasso der Wahrheit', 'Das Lasso der Zeit', 'Das Feuer-Lasso', 'Das Eis-Lasso'],
    ['Wessen Partner ist Robin?', 'Batman', 'Superman', 'Flash', 'Green Arrow'],
    ['Welche Farbe hat der Hulk normalerweise?', 'Grün', 'Blau', 'Rot', 'Violett'],
    ['Welcher Held stammt aus Asgard?', 'Thor', 'Vision', 'Hawkeye', 'Falcon'],
    ['Was ist an Daredevil besonders?', 'Er ist blind', 'Er ist unsichtbar', 'Er kann fliegen', 'Er ist ein Pferd'],
    ['Was kann Deadpool besonders gut?', 'Sich selbst heilen', 'Fliegen', 'Das Wetter machen', 'Schrumpfen'],
    ['Was kann Magneto beherrschen?', 'Metall', 'Feuer', 'Wasser', 'Tiere'],
    ['Wie heisst Batmans geheimes Versteck?', 'Die Bathöhle', 'Die Festung der Einsamkeit', 'Der Stark Tower', 'Das Sanctum'],
    ['Wie heisst Wonder Woman im normalen Leben?', 'Diana Prince', 'Lois Lane', 'Kara Danvers', 'Selina Kyle'],
];
const MEDIUM = [
    ['Für welche Zeitung fotografiert Peter Parker?', 'Daily Bugle', 'Daily Planet', 'New York Post', 'Central Times'],
    ['Wie heisst Black Widow mit richtigem Namen?', 'Natasha Romanoff', 'Wanda Maximoff', 'Carol Danvers', 'Jean Grey'],
    ['Was war Doctor Strange, bevor er zauberte?', 'Chirurg', 'Pilot', 'Polizist', 'Lehrer'],
    ['Woher hat Green Lantern seine Kraft?', 'Aus einem Ring', 'Aus einem Hammer', 'Von einer Spinne', 'Aus einem Umhang'],
    ['Wie heisst Superman auf Kryptonisch?', 'Kal-El', 'Jor-El', 'Zod', 'Bizarro'],
    ['Wie heisst Iron Mans Computerhelfer in den Filmen?', 'J.A.R.V.I.S.', 'HAL', 'K.I.T.T.', 'R2-D2'],
    ['Was kann Storm von den X-Men steuern?', 'Das Wetter', 'Metall', 'Die Zeit', 'Pflanzen'],
    ['Welches Wort verwandelt Billy Batson in einen Superhelden?', 'Shazam', 'Abrakadabra', 'Simsalabim', 'Hokuspokus'],
    ['Wie heisst Catwoman mit richtigem Namen?', 'Selina Kyle', 'Harley Quinn', 'Pamela Isley', 'Barbara Gordon'],
    ['Wie heisst Black Panther mit richtigem Namen?', 'T’Challa', 'M’Baku', 'N’Jadaka', 'Shuri'],
    ['Wie heisst Captain Marvel mit richtigem Namen?', 'Carol Danvers', 'Kamala Khan', 'Natasha Romanoff', 'Diana Prince'],
    ['Wie heisst He-Mans Planet?', 'Eternia', 'Etheria', 'Krypton', 'Arcadia'],
    ['Wie heisst He-Man im normalen Leben?', 'Prinz Adam', 'Prinz Eric', 'Prinz Leo', 'Prinz Duncan'],
    ['Wie heisst He-Mans Erzfeind?', 'Skeletor', 'Hordak', 'Beast Man', 'Trap Jaw'],
    ['Welche Burg beschützt He-Man?', 'Castle Grayskull', 'Snake Mountain', 'Viper Tower', 'Bright Moon'],
    ['Wie heisst der grüne Tiger, auf dem He-Man reitet?', 'Battle Cat', 'Panthor', 'Swift Wind', 'Stridor'],
    ['Wo hat Skeletor sein Versteck?', 'Snake Mountain', 'Castle Grayskull', 'Fright Zone', 'Bright Moon'],
    ['Wie heisst der kleine, schwebende Zauberer bei He-Man?', 'Orko', 'Gwildor', 'Roboto', 'Moss Man'],
    ['Was ruft Prinz Adam, bevor er zu He-Man wird?', 'Bei der Macht von Grayskull!', 'Avengers, sammeln!', 'Shazam!', 'Hulk zerschmettern!'],
    ['Wie heisst Prinz Adams Zwillingsschwester?', 'Adora', 'Teela', 'Evil-Lyn', 'Glimmer'],
    ['Welchen Infinity-Stein trägt Vision in der Stirn?', 'Den Gedankenstein', 'Den Zeitstein', 'Den Seelenstein', 'Den Machtstein'],
    ['Wie viele Infinity-Steine gibt es?', 'Sechs', 'Vier', 'Fünf', 'Sieben'],
    ['In welcher Stadt wohnt Flash (Barry Allen)?', 'Central City', 'Star City', 'Coast City', 'Gotham City'],
    ['Welcher Superheld beschützt Star City?', 'Green Arrow', 'Flash', 'Aquaman', 'Cyborg'],
    ['Wie heisst Supermans Versteck im ewigen Eis?', 'Die Festung der Einsamkeit', 'Die Bathöhle', 'Der Watchtower', 'Das Sanctum Sanctorum'],
    ['Wie heisst Thors Vater?', 'Odin', 'Loki', 'Heimdall', 'Surtur'],
    ['Welche Adoptivtochter von Thanos hat grüne Haut?', 'Gamora', 'Nebula', 'Mantis', 'Proxima Midnight'],
    ['Wie heisst der Waschbär bei den Guardians of the Galaxy?', 'Rocket', 'Groot', 'Drax', 'Yondu'],
    ['Wer regiert Latveria mit einer Metallmaske?', 'Doctor Doom', 'Magneto', 'Ultron', 'Red Skull'],
    ['Welcher X-Man schiesst Laserstrahlen aus den Augen?', 'Cyclops', 'Beast', 'Iceman', 'Angel'],
    ['Wie heisst Supermans glatzköpfiger Erzfeind?', 'Lex Luthor', 'Brainiac', 'Darkseid', 'General Zod'],
    ['Wie heisst Supermans Reporterkollegin und Freundin?', 'Lois Lane', 'Lana Lang', 'Vicki Vale', 'Iris West'],
    ['Wie heisst Star-Lord im normalen Leben?', 'Peter Quill', 'Peter Parker', 'Scott Lang', 'Wade Wilson'],
    ['Wie heisst Thors neue Waffe, eigentlich eine Axt, in «Infinity War»?', 'Stormbreaker', 'Mjölnir', 'Gungnir', 'Jarnbjorn'],
    ['Wie heisst der erste Film des Marvel Cinematic Universe (2008)?', 'Iron Man', 'Der unglaubliche Hulk', 'Thor', 'Captain America'],
    ['Wer spielte Iron Man in den Marvel-Filmen?', 'Robert Downey Jr.', 'Chris Evans', 'Mark Ruffalo', 'Jeremy Renner'],
];
const NERD = [
    ['Wie heisst Battle Cat, wenn er nur ein ängstlicher Tiger ist?', 'Cringer', 'Panthor', 'Kitty', 'Clawful'],
    ['Wer ist der Waffenmeister von Eternia und Ziehvater von Teela?', 'Man-At-Arms', 'King Randor', 'Stratos', 'Ram Man'],
    ['Welche Spielzeugfirma brachte 1982 die «Masters of the Universe»-Figuren heraus?', 'Mattel', 'Hasbro', 'Kenner', 'Lego'],
    ['Wie heisst die Zauberin, die Skeletor dient und ihn gern verraten würde?', 'Evil-Lyn', 'Shadow Weaver', 'Catra', 'Teela'],
    ['In welchem Heft tauchte Batman 1939 zum ersten Mal auf?', 'Detective Comics #27', 'Action Comics #1', 'Amazing Fantasy #15', 'Tales of Suspense #39'],
    ['In welchem Heft tauchte Spider-Man 1962 zum ersten Mal auf?', 'Amazing Fantasy #15', 'Detective Comics #27', 'Fantastic Four #1', 'Strange Tales #110'],
    ['In welchem Jahr erschien Superman zum ersten Mal?', '1938', '1929', '1945', '1952'],
    ['Wer erfand Superman?', 'Jerry Siegel und Joe Shuster', 'Stan Lee und Jack Kirby', 'Bob Kane und Bill Finger', 'Alan Moore und Dave Gibbons'],
    ['Wer erfand zusammen mit Steve Ditko Spider-Man?', 'Stan Lee', 'Jack Kirby', 'Bob Kane', 'Frank Miller'],
    ['Wie lautet Wolverines richtiger Geburtsname?', 'James Howlett', 'Logan Summers', 'Victor Creed', 'Scott Howlett'],
    ['Wie heisst Cyclops mit richtigem Namen?', 'Scott Summers', 'Hank McCoy', 'Bobby Drake', 'Warren Worthington'],
    ['Wie heisst Supermans Vater auf Krypton?', 'Jor-El', 'Kal-El', 'Zor-El', 'Dru-Zod'],
    ['Von welchem Himmelskörper stammt Thanos?', 'Titan', 'Xandar', 'Sakaar', 'Hala'],
    ['Wie heisst Supermans Hund?', 'Krypto', 'Ace', 'Streaky', 'Comet'],
    ['Wie heisst Flashs schneller Erzfeind im gelben Anzug?', 'Reverse-Flash', 'Captain Cold', 'Gorilla Grodd', 'Mirror Master'],
    ['Welche Farbe hat Sinestros Ring?', 'Gelb', 'Grün', 'Rot', 'Violett'],
    ['Welcher Robin wird später zu Nightwing?', 'Dick Grayson', 'Jason Todd', 'Tim Drake', 'Damian Wayne'],
    ['Was war Harley Quinn früher?', 'Psychiaterin im Arkham Asylum', 'Polizistin in Gotham', 'Zirkusartistin', 'Reporterin'],
    ['Wie heisst die Frau von Mister Fantastic?', 'Sue Storm', 'Jean Grey', 'Janet van Dyne', 'Pepper Potts'],
    ['Welcher Ghost Rider hat seine Seele verkauft?', 'Johnny Blaze', 'Johnny Storm', 'Matt Murdock', 'Marc Spector'],
    ['Wer erfand Batman zusammen mit Bill Finger?', 'Bob Kane', 'Stan Lee', 'Joe Shuster', 'Will Eisner'],
    ['Was bedeutet das Zeichen auf Supermans Brust auf Kryptonisch?', 'Hoffnung', 'Kraft', 'Frieden', 'Familie'],
];
const LEVELS = [
    { list: EASY, n: 3, mult: 1, label: '' },
    { list: MEDIUM, n: 4, mult: 1.5, label: '💪 Schwierig' },
    { list: NERD, n: 3, mult: 2, label: '🤓 Nerd-Frage' },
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
    $('qNum').textContent = `Frage ${game.i + 1} von ${ROUND}` + (LEVELS[lvl].label ? ` · ${LEVELS[lvl].label}` : '');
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
        flash(k < 0 ? 'Zeit abgelaufen! ⏰' : 'Leider falsch!', 'bad');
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
    $('overTitle').textContent = record ? 'Neuer Rekord! 🎉' : game.right >= 8 ? 'Superheld! 🦸' : game.right >= 5 ? 'Gut gemacht! 💪' : 'Nochmal versuchen! 🎄';
    $('overScore').textContent = `${fmt(s)} Punkte`;
    $('overText').textContent = `${game.right} von ${ROUND} richtig · längste Serie ${game.bestStreak}`;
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
