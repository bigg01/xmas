// Business English – learning game: 12 exercises per round (4 per level), each followed by a short explanation.
// Exercise types: vocabulary, fill the gap, polite or not, false friends, abbreviations, idioms.
// Mistakes are remembered in localStorage and come back first in later rounds; the end screen lists them to review.
'use strict';

const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
const PER_LEVEL = 4, ROUND = PER_LEVEL * 3;

const TYPES = {
    vocab: '📖 Vocabulary', gap: '✍️ Fill the gap', polite: '🎩 Polite or not?',
    false: '⚠️ False friends', abbr: '🔤 Abbreviations', idiom: '💬 Idioms',
};

// [type, prompt, right answer, wrong, wrong, wrong, explanation (German)]
const LEVELS = [[
    ['vocab', 'Wie heisst «Rechnung» (an einen Kunden) auf Englisch?', 'invoice', 'receipt', 'calculation', 'account', '«Invoice» ist die Rechnung, die du stellst. Eine «receipt» ist die Quittung nach dem Bezahlen.'],
    ['vocab', 'Wie heisst «Abteilung» auf Englisch?', 'department', 'apartment', 'compartment', 'division room', '«Department» = Abteilung. Achtung: «apartment» ist eine Wohnung.'],
    ['vocab', 'Wie heisst «Lebenslauf» auf Englisch?', 'CV', 'life run', 'biography sheet', 'career paper', '«CV» (curriculum vitae) im britischen Englisch, in den USA sagt man meist «résumé».'],
    ['vocab', 'Wie heisst «Gehalt» auf Englisch?', 'salary', 'content', 'holding', 'gage', '«Salary» ist das feste Monats- oder Jahresgehalt; «wage» ist eher der Stundenlohn.'],
    ['vocab', 'Wie heisst «Arbeitskollege» auf Englisch?', 'colleague', 'college', 'collector', 'collage', '«Colleague» – die Betonung liegt auf der ersten Silbe: COL-league. «College» ist eine Hochschule.'],
    ['vocab', 'Wie heisst «Kunde» auf Englisch?', 'customer', 'costumer', 'custom', 'cunning', '«Customer» oder bei Dienstleistungen «client». «Custom» heisst Brauch, «customs» der Zoll.'],
    ['vocab', 'Wie heisst «Bewerbung» (für eine Stelle) auf Englisch?', 'application', 'applause', 'appliance', 'appointment', '«Job application». Ein «appointment» ist ein Termin, eine «appliance» ein Haushaltsgerät.'],
    ['vocab', 'Wie heisst «Frist» oder «Abgabetermin» auf Englisch?', 'deadline', 'dateline', 'end term', 'finish date', '«The deadline is Friday.» – bis Freitag muss es fertig sein.'],
    ['gap', 'I look forward to ___ from you.', 'hearing', 'hear', 'heard', 'have heard', 'Nach «look forward to» folgt immer die -ing-Form: «I look forward to meeting you.»'],
    ['gap', 'Please find ___ the report for November.', 'attached', 'attaching', 'attach', 'attachment', '«Please find attached …» ist die klassische Formel für einen Anhang in E-Mails.'],
    ['gap', 'Could you send me the file ___ Friday?', 'by', 'until', 'since', 'till', '«By Friday» = spätestens bis Freitag. «Until Friday» heisst durchgehend bis Freitag.'],
    ['gap', 'Dear Ms Brown, … Yours ___', 'sincerely', 'faithfully', 'friendly', 'kindly', 'Kennst du den Namen, schreibst du «Yours sincerely». Bei «Dear Sir or Madam» heisst es «Yours faithfully».'],
    ['abbr', 'Was bedeutet «ASAP»?', 'as soon as possible', 'as simple as possible', 'all staff at party', 'after sales and purchase', '«ASAP» = so bald wie möglich. Klingt schnell unhöflich – «at your earliest convenience» ist freundlicher.'],
    ['abbr', 'Was bedeutet «FYI»?', 'for your information', 'for your interest', 'find your invoice', 'file your idea', '«FYI» schreibt man, wenn man etwas nur zur Kenntnis weiterleitet.'],
    ['abbr', 'Was bedeutet «HR»?', 'Human Resources', 'Head of Reception', 'Hourly Rate', 'Holiday Request', '«HR» ist die Personalabteilung.'],
    ['abbr', 'Was bedeutet «CEO»?', 'Chief Executive Officer', 'Central Economy Office', 'Chief Expert of Operations', 'Company Event Organiser', 'Der «CEO» ist die Geschäftsführerin oder der Geschäftsführer; der «CFO» ist für die Finanzen zuständig.'],
    ['polite', 'Welcher Satz ist am höflichsten?', 'Could you possibly send me the figures by Friday?', 'Send me the figures by Friday.', 'I want the figures on Friday.', 'Give me the figures, please.', 'Mit «Could you possibly …» bittest du sehr höflich. Befehlsformen wirken im Englischen schnell grob.'],
    ['polite', 'Wie meldest du dich höflich, wenn du jemanden am Telefon nicht verstehst?', 'Sorry, could you repeat that, please?', 'What?', 'Speak louder!', 'Again.', '«Sorry, could you repeat that, please?» oder «Sorry, I didn’t catch that.»'],
    ['vocab', 'Wie heisst «Weihnachtsessen der Firma» auf Englisch?', 'office Christmas party', 'company feeding', 'staff dinner duty', 'firm festival', 'Die «office Christmas party» oder «work Christmas party» – Small Talk inklusive.'],
    ['gap', 'We wish you a Merry Christmas and a ___ New Year.', 'Happy', 'Merry', 'Lucky', 'Good', 'Die feste Formel lautet «Merry Christmas and a Happy New Year».'],
], [
    ['false', 'Was bedeutet «to become»?', 'werden', 'bekommen', 'bequem sein', 'beginnen', '«I became a manager» = Ich wurde Manager. «Bekommen» heisst «to get» oder «to receive».'],
    ['false', 'Was bedeutet «eventually»?', 'schliesslich', 'eventuell', 'ewig', 'sofort', '«Eventually» = am Ende, schliesslich. «Eventuell» heisst «possibly» oder «perhaps».'],
    ['false', 'Was bedeutet «actual»?', 'tatsächlich', 'aktuell', 'akut', 'aktiv', '«The actual cost» = die tatsächlichen Kosten. «Aktuell» heisst «current» oder «up to date».'],
    ['false', 'Was ist ein «chef»?', 'ein Koch', 'ein Vorgesetzter', 'eine Firmenchefin', 'ein Direktor', 'Ein «chef» kocht. Der Chef im Büro ist der «boss», «manager» oder «head of …».'],
    ['false', 'Was bedeutet «billion»?', 'Milliarde', 'Billion', 'Million', 'Billiarde', '1 billion = 1’000’000’000 = eine Milliarde. Die deutsche Billion ist im Englischen «trillion».'],
    ['false', 'Was bedeutet «sensible»?', 'vernünftig', 'sensibel', 'sensationell', 'sinnlos', '«A sensible decision» = eine vernünftige Entscheidung. «Sensibel» heisst «sensitive».'],
    ['false', 'Was bedeutet «to assist»?', 'helfen', 'anwesend sein', 'beisitzen', 'versichern', '«To assist» = helfen. An einem Meeting anwesend sein heisst «to attend».'],
    ['false', 'Was bedeutet «handy» im Englischen?', 'praktisch', 'Mobiltelefon', 'handlich klein', 'händisch', '«That’s handy!» = Das ist praktisch! Das Handy heisst «mobile (phone)» oder «cell phone».'],
    ['vocab', 'Wie heisst «Umsatz» auf Englisch?', 'turnover', 'conversion', 'overturn', 'sales tax', '«Turnover» (UK) oder «revenue». «Sales tax» ist die Umsatzsteuer.'],
    ['vocab', 'Wie heisst «Gewinn» (einer Firma) auf Englisch?', 'profit', 'win', 'benefit', 'price', '«Profit» = Gewinn. «Benefit» ist ein Vorteil oder eine Zusatzleistung, «price» der Preis.'],
    ['vocab', 'Wie heisst «Aktionär» auf Englisch?', 'shareholder', 'actionary', 'share keeper', 'stock actor', '«Shareholder» oder «stockholder». Die Aktie ist eine «share».'],
    ['gap', 'We have been working with them ___ 2019.', 'since', 'for', 'from', 'ago', '«Since» + Zeitpunkt (since 2019), «for» + Zeitdauer (for five years).'],
    ['gap', 'The meeting has been ___ to next Tuesday.', 'postponed', 'cancelled', 'retired', 'expired', '«To postpone» = verschieben. «Cancelled» heisst abgesagt – das kann man nicht auf Dienstag verschieben.'],
    ['gap', 'I’m afraid I can’t ___ the meeting tomorrow.', 'attend', 'assist', 'visit', 'frequent', '«To attend a meeting» = an einem Meeting teilnehmen. «I’m afraid …» macht eine Absage höflich.'],
    ['gap', 'Please ___ me in on the e-mail.', 'copy', 'paste', 'write', 'take', '«Copy me in» (oder «cc me») = setz mich in Kopie.'],
    ['polite', 'Wie widersprichst du höflich in einem Meeting?', 'I see your point, but I’m not sure that’s the best option.', 'You are wrong.', 'That’s nonsense.', 'No way.', 'Erst Verständnis zeigen («I see your point»), dann vorsichtig widersprechen – typisch für Business English.'],
    ['polite', 'Wie unterbrichst du höflich?', 'Sorry to interrupt, but could I add something?', 'Stop talking, please.', 'Wait, it’s my turn now!', 'Listen to me.', '«Sorry to interrupt, but …» oder «If I could just come in here …».'],
    ['polite', 'Wie fragst du am Telefon höflich nach dem Namen?', 'May I ask who’s calling, please?', 'Who are you?', 'Name?', 'Who is there?', '«May I ask who’s calling?» oder «Could I have your name, please?»'],
    ['polite', 'Wie lehnst du eine Einladung höflich ab?', 'Thank you for the invitation, but unfortunately I can’t make it.', 'No, I don’t want to come.', 'I have better things to do.', 'Maybe, we will see.', 'Danken, «unfortunately» und kurz absagen – ohne lange Ausreden.'],
    ['abbr', 'Was bedeutet «Q4» in einem Bericht?', 'das vierte Quartal', 'die vierte Qualitätsstufe', 'vier Fragen', 'die vierte Woche', '«Q4» = Oktober bis Dezember – für viele Firmen das Jahresendgeschäft vor Weihnachten.'],
], [
    ['idiom', 'Was bedeutet «to touch base»?', 'kurz Kontakt aufnehmen', 'Baseball spielen', 'die Grundlagen schaffen', 'den Boden berühren', '«Let’s touch base next week» = Lass uns nächste Woche kurz sprechen.'],
    ['idiom', 'Was ist eine «ballpark figure»?', 'eine grobe Schätzung', 'die Miete für ein Stadion', 'eine exakte Zahl', 'ein Sportumsatz', '«Can you give me a ballpark figure?» = Ungefähr wie viel?'],
    ['idiom', 'Was bedeutet «the bottom line»?', 'unterm Strich, das Entscheidende', 'die letzte Zeile im Brief', 'der tiefste Preis', 'die Fusszeile', '«The bottom line is …» = Unterm Strich … Ursprünglich die letzte Zeile der Bilanz.'],
    ['idiom', 'Was bedeutet «to be on the same page»?', 'den gleichen Wissensstand haben', 'im gleichen Buch lesen', 'die gleiche Seite drucken', 'gleich viel verdienen', '«Let’s make sure we’re on the same page» = Lass uns sicherstellen, dass wir uns einig sind.'],
    ['idiom', 'Was bedeutet «to cut corners»?', 'pfuschen, um Zeit oder Geld zu sparen', 'Ecken abrunden', 'ein Büro umbauen', 'den Gewinn steigern', '«Don’t cut corners on safety» = Spar nicht an der Sicherheit.'],
    ['idiom', 'Was bedeutet «to put something on hold»?', 'etwas vorerst auf Eis legen', 'etwas festhalten', 'etwas verkaufen', 'etwas beschleunigen', '«The project is on hold» = Das Projekt ruht vorerst. Am Telefon heisst «on hold» in der Warteschleife.'],
    ['idiom', 'Was bedeutet «to think outside the box»?', 'unkonventionell denken', 'im Freien arbeiten', 'ein Paket öffnen', 'nicht nachdenken', 'Wer «outside the box» denkt, löst Probleme kreativ und abseits der üblichen Wege.'],
    ['idiom', 'Was ist «a win-win situation»?', 'eine Lage, in der beide Seiten profitieren', 'ein doppelter Sieg im Sport', 'ein Gewinnspiel', 'ein Streit ohne Ende', 'Bei einem «win-win» gewinnen beide Verhandlungspartner.'],
    ['abbr', 'Was bedeutet «EOD» in einer E-Mail?', 'end of day', 'end of discussion', 'every other day', 'error on delivery', '«I’ll send it by EOD» = bis Ende des Arbeitstags.'],
    ['abbr', 'Was bedeutet «KPI»?', 'key performance indicator', 'key price index', 'known project issue', 'king of profit increase', 'Ein «KPI» ist eine Kennzahl, mit der man Erfolg misst, z. B. Umsatz pro Kunde.'],
    ['abbr', 'Was bedeutet «ROI»?', 'return on investment', 'rate of inflation', 'result of interest', 'risk of insolvency', 'Der «ROI» zeigt, wie viel eine Investition im Verhältnis zum Einsatz einbringt.'],
    ['abbr', 'Was bedeutet «OOO» in einer automatischen Antwort?', 'out of office', 'out of order', 'only on ordinary days', 'over and out', '«I’m OOO until 3 January» = Ich bin bis 3. Januar abwesend – typisch über die Feiertage.'],
    ['gap', 'If we ___ the contract today, we will start in January.', 'sign', 'will sign', 'signed', 'would sign', 'Im «if»-Satz des ersten Konditionals steht das Präsens, kein «will».'],
    ['gap', 'The figures ___ by the finance team yesterday.', 'were checked', 'have been checked', 'are checked', 'checked', 'Passiv in der Vergangenheit mit festem Zeitpunkt («yesterday»): «were checked».'],
    ['gap', 'Neither the manager nor the employees ___ aware of the change.', 'were', 'was', 'is', 'has been', 'Bei «neither … nor» richtet sich das Verb nach dem näheren Subjekt: «the employees were».'],
    ['gap', 'We are pleased ___ you that your order has been shipped.', 'to inform', 'informing', 'inform', 'for informing', '«We are pleased to inform you …» ist eine feste, formelle Briefformel.'],
    ['polite', 'Welche Formulierung ist in einer Beschwerde-Antwort am professionellsten?', 'We apologise for any inconvenience this may have caused.', 'Not our fault.', 'Sorry, these things happen.', 'Please stop complaining.', '«We apologise for any inconvenience» ist die klassische, neutrale Entschuldigung im Kundendienst.'],
    ['polite', 'Wie erinnerst du höflich an eine unbeantwortete E-Mail?', 'Just following up on my e-mail from last week.', 'Why haven’t you answered?', 'Answer me now.', 'Did you even read my e-mail?', '«Just following up on …» ist freundlich und gängig für Erinnerungen.'],
    ['false', 'Was bedeutet «to control» im Business English meist?', 'steuern, lenken', 'kontrollieren, überprüfen', 'zählen', 'verbieten', '«To control costs» = Kosten steuern. Überprüfen heisst «to check» oder «to inspect».'],
    ['false', 'Was ist ein «concern» in «I have a concern»?', 'eine Sorge oder ein Bedenken', 'ein Konzern', 'ein Konzert', 'eine Konzession', '«I have a concern» = Ich habe Bedenken. Ein Konzern ist eine «group» oder «corporation».'],
]];
const MULT = [1, 1.5, 2];

const game = {
    state: 'title', list: [], i: 0, score: 0, right: 0, streak: 0, bestStreak: 0, locked: false, answers: [], missed: [],
    best: store.get('businessEnglish.best', 0),
};

function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
}

function newGame() {
    Sound.unlock();
    // per level: first items answered wrong before, then unseen ones, then the rest
    const wrong = new Set(store.get('businessEnglish.wrong', []));
    const seen = new Set(store.get('businessEnglish.seen', []));
    const list = [];
    LEVELS.forEach((items, lvl) => {
        const a = shuffle(items.filter(q => wrong.has(q[1]))).slice(0, 2);
        const b = shuffle(items.filter(q => !wrong.has(q[1]) && !seen.has(q[1])));
        const c = shuffle(items.filter(q => !wrong.has(q[1]) && seen.has(q[1])));
        for (const q of [...a, ...b, ...c].slice(0, PER_LEVEL)) list.push({ q, lvl });
    });
    store.set('businessEnglish.seen', [...list.map(x => x.q[1]), ...seen].slice(0, 3 * ROUND));
    Object.assign(game, { state: 'play', list, i: 0, score: 0, right: 0, streak: 0, bestStreak: 0, missed: [] });
    showOverlay(null);
    ask();
}

function ask() {
    const { q, lvl } = game.list[game.i];
    game.answers = shuffle(q.slice(2, 6).map((text, k) => ({ text, ok: k === 0 })));
    game.locked = false;
    $('qNum').textContent = `Aufgabe ${game.i + 1} von ${ROUND}`;
    $('qType').textContent = TYPES[q[0]];
    $('level').textContent = ['Level 1', 'Level 2', 'Level 3'][lvl];
    $('question').textContent = q[1];
    $('question').classList.toggle('en', q[0] === 'gap');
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
    $('tip').hidden = true;
    $('nextBtn').hidden = true;
    $('card').classList.remove('pop'); void $('card').offsetWidth; $('card').classList.add('pop');
    updateHud();
}

function answer(k) {
    if (game.locked || game.state !== 'play') return;
    game.locked = true;
    const { q, lvl } = game.list[game.i];
    const btns = [...$('answers').children];
    const ok = game.answers.findIndex(a => a.ok);
    btns.forEach(b => { b.disabled = true; });
    btns[ok].classList.add('right');
    const wrong = new Set(store.get('businessEnglish.wrong', []));
    if (k === ok) {
        game.right++;
        game.streak++;
        game.bestStreak = Math.max(game.bestStreak, game.streak);
        let pts = Math.round(100 * MULT[lvl]);
        if (game.streak >= 3) pts += 25 * (game.streak - 2);
        game.score += pts;
        wrong.delete(q[1]);
        flash(`Correct! +${pts}` + (game.streak >= 3 ? ` 🔥 ${game.streak}` : ''), 'good');
        Sound.chime([784, 988, 1175]);
        vibrate(15);
    } else {
        game.streak = 0;
        btns[k].classList.add('wrong');
        game.missed.push(q);
        wrong.add(q[1]);
        flash('Not quite!', 'bad');
        Sound.note(220, 0, 0.3, 0.1, 'sawtooth', 150);
        vibrate(60);
    }
    store.set('businessEnglish.wrong', [...wrong].slice(-60));
    $('tip').innerHTML = '';
    const b = document.createElement('b');
    b.textContent = k === ok ? '✅ ' : `💡 Richtig: ${q[2]} · `;
    $('tip').append(b, document.createTextNode(q[6]));
    $('tip').hidden = false;
    $('nextBtn').textContent = game.i + 1 < ROUND ? 'Weiter ▶' : 'Auswertung ▶';
    $('nextBtn').hidden = false;
    $('nextBtn').focus({ preventScroll: true });
    updateHud();
}

function next() {
    if (!game.locked || game.state !== 'play') return;
    game.i++;
    if (game.i < ROUND) ask(); else finish();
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
    if (record) { game.best = s; store.set('businessEnglish.best', s); }
    updateHud();
    $('overTitle').textContent = record ? 'New record! 🎉' : game.right >= 10 ? 'Excellent! 🎩' : game.right >= 7 ? 'Well done! 👍' : 'Keep practising! 🎄';
    $('overScore').textContent = `${fmt(s)} Punkte`;
    $('overText').textContent = `${game.right} von ${ROUND} richtig · längste Serie ${game.bestStreak}`;
    const rev = $('review');
    rev.textContent = '';
    if (game.missed.length) {
        const h = document.createElement('h3');
        h.textContent = '📝 Zum Wiederholen';
        rev.appendChild(h);
        for (const q of game.missed) {
            const li = document.createElement('div');
            li.className = 'rv';
            const p = document.createElement('span');
            p.textContent = q[1];
            const a = document.createElement('b');
            a.textContent = q[2];
            li.append(p, a);
            rev.appendChild(li);
        }
    }
    rev.hidden = !game.missed.length;
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'business-english', s, game.right);
    if (game.right >= 10) Sound.jingle(); else if (game.right < 6) Sound.sad();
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
        if (!game.locked) {
            const k = 'abcd1234'.indexOf(e.key.toLowerCase());
            if (k >= 0) answer(k % 4);
        } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); }
    } else if ((e.key === 'Enter' || e.key === ' ') && document.querySelector('.overlay.show #playBtn, .overlay.show #againBtn')) {
        e.preventDefault();
        newGame();
    }
});
$('nextBtn').addEventListener('click', next);
$('playBtn').addEventListener('click', newGame);
$('againBtn').addEventListener('click', newGame);

Kit.init();
updateHud();
