// Galaxie-Päcklipost – a small text adventure in Swiss German.
// As an elf apprentice you deliver a misaddressed present across the galaxy before midnight.
// Engine: ROOMS + ITEMS data, a tiny verb/object parser (with synonyms) and tap chips for phones.
'use strict';

const { $, store, fmt, Sound, showOverlay } = Kit;
const SAVE = 'galaxiePost.save';
const MAX_POINTS = 100;

// ---------------------------------------------------------------------------
// World
// ---------------------------------------------------------------------------
const DIRS = { n: 'Norde', s: 'Süde', o: 'Oste', w: 'Weste', ii: 'ine', uus: 'use' };
const DIR_WORDS = {
    n: 'n', nord: 'n', norde: 'n', s: 's', sued: 's', sueden: 's', suede: 's', o: 'o', ost: 'o', oste: 'o', e: 'o', w: 'w', west: 'w', weste: 'w',
    ii: 'ii', ine: 'ii', inne: 'ii', rii: 'ii', ein: 'ii', iistiige: 'ii', istiige: 'ii', uus: 'uus', use: 'uus', usse: 'uus', raus: 'uus', ussteige: 'uus', usstiige: 'uus',
};

const ROOMS = {
    halle: {
        name: 'Päcklipost-Halle (Nordpol)',
        desc: s => 'Förderbänder rattered dur e riesigi Halle. Tuusigi Päckli flüüged in Röhre mit de Uufschrift «GALAXIE-EXPRESS». '
            + (s.items.stern === 'halle' ? 'I de Mitti staht en Christbaum, zoberst lüüchtet en goldige Stärn. ' : 'I de Mitti staht en Christbaum – ohni Stärn gseht er echli truurig us. ')
            + 'Im Norde isch s Büro vom Oberelf, im Weste d Garderobe und im Oste d Startrampe.',
        exits: { n: 'buero', w: 'garderobe', o: 'rampe' },
    },
    buero: {
        name: 'Büro vom Oberelf',
        desc: s => 'Es Büro voller Formular, Kafitasse und Wunschzettel. De Oberelf Fridolin sitzt hinder emne Pult und stöhnt. '
            + (s.items.stempel === 'buero' ? 'Uf em Pult liit en Stämpel. ' : '') + 'Im Süde gaht’s zrugg i d Halle.',
        exits: { s: 'halle' },
    },
    garderobe: {
        name: 'Garderobe',
        desc: s => 'Hie hanged Elfe-Mänteli a Hägge. '
            + (s.items.schal === 'garderobe' ? 'En dicke, rot-wiiss gstreifte Schal hanget a dim Hägge. ' : '')
            + (s.items.dose === 'garderobe' ? 'Uf de Bank staht e Guetzlidose. ' : '') + 'Im Oste isch d Halle.',
        exits: { o: 'halle' },
    },
    rampe: {
        name: 'Startrampe',
        desc: () => 'Uf de Rampe staht en Rakete-Schlitte mit Kufe us Titan und emne blinkende Bordcomputer. Uf de Siite staht «RUDI-3000». Du chasch iistiige. Im Weste isch d Halle.',
        exits: { w: 'halle', ii: 'schlitte' },
    },
    schlitte: {
        name: 'Im Rakete-Schlitte',
        desc: s => `S Cockpit schmöckt nach Zimt und Maschineöl. De Bordcomputer RUDI-3000 blinkt gelangwiilet. De Schlitte staht grad ${PLACES[s.at].where}. `
            + 'Mit «flüg nach …» gaht’s los. Mit «use» stiigsch us.',
        exits: { uus: s => PLACES[s.at].room },
    },
    mond: {
        name: 'Iis-Mond, Landeplatz',
        desc: () => 'Alles isch wiiss, glitzerig und sooo chalt. Dini Ohre wärded zu Iiszapfe. Im Norde gsehsch en Krater. De Schlitte staht hinder dir (ine).',
        exits: { n: 'krater', ii: 'schlitte' },
    },
    krater: {
        name: 'Im Krater',
        desc: s => s.flags.schnaegg
            ? 'De Schnee-Schnägg schlüüft zfriede mit sim neue Schal im Krater ume und summt es Wiehnachtsliedli. ' + (s.items.paeckli === 'krater' ? 'Am Bode liit es Päckli mit ere goldige Masche! ' : '') + 'Im Süde isch de Landeplatz.'
            : 'En riesige Schnee-Schnägg hät sich im Krater zämegrollt und schlotteret. Under ihm luegt e goldigi Masche vore – das muess s Päckli sii! Er laat dich nöd anne. Im Süde isch de Landeplatz.',
        exits: { s: 'mond' },
    },
    amt: {
        name: 'Planet Bürokratia, Warteruum',
        desc: s => 'En Warteruum, so gross wie es Fuessballfäld. Tuusigi Wäse warted. Uf de Aazeig lüüchtet «Nummer 24». '
            + (s.items.nummer === 'amt' ? 'Näbe de Tür staht en Nummere-Automat. ' : '') + 'Im Norde isch de Schalter. De Schlitte parkiert vor de Tür (ine).',
        exits: { n: 'schalter', ii: 'schlitte' },
    },
    schalter: {
        name: 'Schalter 24',
        desc: () => 'Hinder em Schalter sitzt de Beamt Blorb, es grüens Wäse mit sächs Ärm und drü Stämpel i jedere Hand. Im Süde isch de Warteruum.',
        exits: { s: 'amt' },
    },
    rand: {
        name: 'Am Rand vo de Galaxie',
        desc: s => s.items.stern === 'inv'
            ? 'De goldig Stärn lüüchtet di Dunkelheit uus: E chliis Hüüsli mit ere Schneemaa-Familie im Garte. Im Feischter brännt kei Liecht. Im Norde isch d Hustür. De Schlitte staht hinder dir (ine).'
            : 'Stockfinschter. Du gsehsch dini eigeti Nase nöd. Irgendwo muess es Hüüsli sii, aber ohni Liecht findsch es nie. De Schlitte isch hinder dir (ine).',
        exits: { n: s => (s.items.stern === 'inv' ? 'zimmer' : null), ii: 'schlitte' },
        blocked: 'Du stolpersch im Dunkle über en Stei. Ohni Liecht gaht’s nöd wiiter.',
    },
    zimmer: {
        name: 'Bim Nova',
        desc: s => s.done ? 'S Nova strahlt über s ganze Gsicht. De Christbaum lüüchtet. Wiehnachte isch grettet!'
            : 'Es chliises Zimmer mit emne mickrige Christbaum. S Chind Nova sitzt am Feischter und luegt truurig i d Stärne. «S Christchindli hät mich vergässe», murmlet’s. Im Süde gaht’s use.',
        exits: { s: 'rand' },
    },
};

// where the sleigh can be
const PLACES = {
    nordpol: { name: 'Nordpol', room: 'rampe', where: 'uf de Startrampe am Nordpol', words: ['nordpol', 'heim', 'hei', 'nordpool'] },
    mond: { name: 'Iis-Mond', room: 'mond', where: 'uf em Iis-Mond', words: ['iis-mond', 'iismond', 'mond', 'eismond'] },
    amt: { name: 'Bürokratia', room: 'amt', where: 'uf em Planet Bürokratia', words: ['buerokratia', 'buerokratie', 'amt', 'buero-planet'] },
    rand: { name: 'Galaxierand', room: 'rand', where: 'am Rand vo de Galaxie', words: ['galaxierand', 'rand', 'nova', 'galaxie-rand'] },
};

const ITEMS = {
    stern: { name: 'Stärn', words: ['staern', 'stern', 'christbaumstaern'], start: 'halle', take: true,
        desc: 'En goldige Christbaumstärn. Er lüüchtet warm – fascht wie e chliini Sunne.' },
    baum: { name: 'Christbaum', words: ['baum', 'christbaum', 'tanne'], start: 'halle', fixed: true,
        desc: s => (s.items.stern === 'halle' ? 'E prächtigi Tanne. Zoberst lüüchtet en goldige Stärn – dä würd sicher au im Dunkle hälfe.' : 'E prächtigi Tanne, nur de Stärn fehlt jetzt.') },
    oberelf: { name: 'Oberelf Fridolin', words: ['oberelf', 'fridolin', 'elf', 'chef'], start: 'buero', fixed: true, person: true,
        desc: 'De Oberelf hät e Brülle uf de Nase und 400 unglisnigi Mails. Er gseht us, als würd er gern mit dir rede.' },
    stempel: { name: 'Stämpel', words: ['staempel', 'stempel'], start: 'buero', take: true,
        desc: 'En offizielle Nordpol-Stämpel: «GENEHMIGT – S CHRISTCHINDLI».' },
    formular: { name: 'Flugformular', words: ['formular', 'flugformular', 'formular24b', 'papier'], start: null, take: true,
        desc: s => (s.flags.stamped ? 'S Flugformular 24-B – offiziell gstämplet. RUDI-3000 wird zfriede sii.' : 'S Flugformular 24-B. Unde fehlt no de Stämpel.') },
    schal: { name: 'Schal', words: ['schal', 'halstuech'], start: 'garderobe', take: true,
        desc: 'En dicke, rot-wiiss gstreifte Wullschal. Wärmt sogar Schnägge.' },
    dose: { name: 'Guetzlidose', words: ['dose', 'guetzlidose', 'blechdose', 'buechse'], start: 'garderobe', take: true,
        desc: s => (s.flags.doseOpen ? 'E Blechdose mit Sterne druf. Si isch offe.' : 'E Blechdose mit Sterne druf. Si isch zue.') },
    zimtstern: { name: 'Zimtstern', words: ['zimtstern', 'guetzli', 'zimtstaern', 'keks'], start: null, take: true,
        desc: 'En perfekte Zimtstern mit glänzigem Zuckerguss. Fascht z schad zum Ässe.' },
    rudi: { name: 'RUDI-3000', words: ['rudi', 'rudi-3000', 'rudi3000', 'computer', 'bordcomputer'], start: 'schlitte', fixed: true, person: true,
        desc: 'En Bordcomputer mit ere rote Lampe als Nase. Er blinkt, als würd er dich bewerte.' },
    schnaegg: { name: 'Schnee-Schnägg', words: ['schnaegg', 'schnecke', 'schnee-schnaegg', 'schneeschnaegg'], start: 'krater', fixed: true, person: true,
        desc: s => (s.flags.schnaegg ? 'De Schnägg träit dä Schal mit Stolz.' : 'En Schnägg so gross wie es Auto, us lauter Schnee. Er schlotteret und sini Fühler sind blau vor Chälti.') },
    paeckli: { name: 'Päckli', words: ['paeckli', 'paket', 'geschenk', 'gschaenk', 'gschaenkli'], start: 'krater', take: s => (s.flags.schnaegg ? true : 'De Schnägg liit druf. Er rührt sich nöd.'),
        desc: 'Es Päckli mit ere goldige Masche. Uf em Etikett staht: «Für s Nova, Hüüsli 1, Galaxierand». Öpper hät «Iis-Mond» drübergchritzlet.' },
    automat: { name: 'Nummere-Automat', words: ['automat', 'nummere-automat', 'nummernautomat'], start: 'amt', fixed: true,
        desc: 'Er spuckt Wartenummere us. Druf staht: «Bitte Nummer näh. Wartezyt: 3 Lichtjahr.»' },
    nummer: { name: 'Wartenummer', words: ['nummer', 'wartenummer', 'zettel', 'ticket'], start: 'amt', take: true,
        desc: 'E Wartenummer: «24». Was für en Zuefall.' },
    blorb: { name: 'Beamt Blorb', words: ['blorb', 'beamt', 'beamte', 'beamter', 'waese'], start: 'schalter', fixed: true, person: true,
        desc: 'Blorb stämplet gliichziitig sächs Formular. Er luegt dich mit drü vo sine füf Auge aa.' },
    koordinate: { name: 'Koordinate', words: ['koordinate', 'koordinaten', 'charte', 'karte'], start: null, take: true,
        desc: 'E Charte mit de Koordinate vom Galaxierand. Unde staht: «Gültig bis Mitternacht.»' },
    nova: { name: 'Nova', words: ['nova', 'chind', 'kind', 'maitli'], start: 'zimmer', fixed: true, person: true,
        desc: 'S Nova isch öppe sibni, hät Sommersprosse und e selbergstrickti Mütze.' },
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let S;
function fresh() {
    const items = {};
    for (const [id, it] of Object.entries(ITEMS)) items[id] = it.start;
    return { room: 'halle', at: 'nordpol', items, flags: {}, points: 0, moves: 0, done: false, log: [] };
}
const here = id => S.items[id] === S.room;
const has = id => S.items[id] === 'inv';
const val = (v, ...a) => (typeof v === 'function' ? v(S, ...a) : v);

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------
const out = $('out');
function print(text, cls = '') {
    S.log.push([text, cls]);
    if (S.log.length > 160) S.log.splice(0, S.log.length - 160);
    render(text, cls);
}
function render(text, cls) {
    const p = document.createElement('p');
    if (cls) p.className = cls;
    p.textContent = text;
    out.appendChild(p);
    out.scrollTop = out.scrollHeight;
}
function award(n, why) {
    S.points += n;
    print(`⭐ +${n} Pünkt – ${why}`, 'pts');
    Sound.chime([784, 988, 1175]);
    updateHud();
}

function describe() {
    const r = ROOMS[S.room];
    print(r.name, 'room');
    print(val(r.desc));
    const vis = Object.keys(ITEMS).filter(id => here(id) && !ITEMS[id].fixed && ITEMS[id].take);
    if (vis.length) print('Du gsehsch: ' + vis.map(id => ITEMS[id].name).join(', ') + '.', 'see');
    chips();
}

// tap chips: exits and things in view
function chips() {
    const box = $('chips');
    box.textContent = '';
    const add = (label, cmd, cls = '') => {
        const b = document.createElement('button');
        b.className = 'chip ' + cls;
        b.textContent = label;
        b.addEventListener('click', () => run(cmd));
        box.appendChild(b);
    };
    if (S.done) return;
    for (const [d, to] of Object.entries(ROOMS[S.room].exits)) if (val(to) !== null) add(`➜ ${DIRS[d]}`, d, 'go');
    if (S.room === 'schlitte') for (const [id, p] of Object.entries(PLACES)) if (id !== S.at && known(id)) add(`🚀 ${p.name}`, `flüg nach ${p.words[0]}`, 'go');
    for (const [id, it] of Object.entries(ITEMS)) if (here(id)) {
        add(it.person ? `💬 ${it.name}` : `👁 ${it.name}`, it.person ? `red mit ${it.words[0]}` : `lueg ${it.words[0]}`, it.person ? 'talk' : '');
    }
}

// ---------------------------------------------------------------------------
// Parser
// ---------------------------------------------------------------------------
const norm = t => t.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[.,!?;:'"«»]/g, ' ').replace(/\s+/g, ' ').trim();
const FILLER = new Set(['de', 'die', 'das', 'd', 's', 'en', 'e', 'es', 'ein', 'eine', 'dr', 'em', 'dem', 'den', 'der', 'mit', 'zu', 'zum', 'zur', 'a', 'am', 'an', 'uf', 'ufs', 'i', 'im', 'in', 'nach', 'noch', 'vo', 'vom', 'bitte', 'mal', 'mol', 'emal']);
const VERBS = {
    look: ['lueg', 'l', 'luege', 'schau', 'schaue', 'betracht', 'betrachte', 'untersuech', 'untersueche', 'x', 'lies', 'lis', 'lese'],
    take: ['nimm', 'naeh', 'naehm', 'hol', 'hole', 'pack', 'packe', 'nehme', 'nimme'],
    drop: ['leg', 'legg', 'lass', 'laa', 'wirf'],
    give: ['gib', 'gäb', 'gaeb', 'geb', 'schenk', 'biete', 'zeig'],
    use: ['bruuch', 'bruch', 'benutz', 'benutze', 'stempel', 'staempel', 'staemple', 'stemple'],
    open: ['oeffne', 'oeffn', 'mach', 'tue'],
    talk: ['red', 'rede', 'frag', 'frog', 'sprich', 'säg', 'saeg', 'hallo', 'gruezi'],
    eat: ['iss', 'aess', 'ess', 'aesse'],
    fly: ['flueg', 'fluege', 'flieg', 'fliege', 'start', 'starte', 'reis'],
    go: ['gang', 'gah', 'geh', 'lauf', 'renn'],
    inv: ['inventar', 'inv', 'i', 'tasche', 'saeck'],
    help: ['hilf', 'hilfe', '?', 'help'],
    hint: ['tipp', 'hiiwiis', 'hinweis'],
    wait: ['wart', 'warte', 'z'],
};
const VERB_OF = {};
for (const [v, ws] of Object.entries(VERBS)) for (const w of ws) VERB_OF[w] = v;

// find item ids named in the words (only ones that are here or carried, unless any)
function findItems(words, any = false) {
    const found = [];
    for (const w of words) {
        for (const [id, it] of Object.entries(ITEMS)) {
            if (!it.words.includes(w) || found.includes(id)) continue;
            if (any || here(id) || has(id)) found.push(id);
        }
    }
    return found;
}

function run(raw) {
    if (!raw.trim()) return;
    Sound.unlock();
    print('> ' + raw, 'cmd');
    if (S.done) { print('S Abentüür isch fertig. Mit «Nomal» fangsch vo vorne aa.'); return; }
    // the first word is the verb (or a direction); filler words are only dropped after it
    const all = norm(raw).split(' ').filter(Boolean);
    const words = [all[0], ...all.slice(1).filter(w => !FILLER.has(w))];
    let verb = VERB_OF[words[0]];
    let rest = words.slice(1);
    if (!verb && DIR_WORDS[words[0]]) { verb = 'go'; rest = words; }
    if (verb === 'go' && rest.length === 0) { print('Wohäre? Probier «gang norde» oder eifach «n».'); return; }
    if (verb === 'open' && rest.includes('uf')) rest = rest.filter(w => w !== 'uf');
    S.moves++;
    if (!verb) { print(pick(['Das verstahn ich nöd. (Tipp: «hilf»)', 'Hä? Das isch kei Wiehnachtswort, wo-n-ich kenn.', 'RUDI-3000 würd jetzt säge: «Ungültigi Iigab, Mensch.»'])); return; }
    VERB_FN[verb](rest);
    updateHud();
    save();
}
const pick = a => a[Math.floor(Math.random() * a.length)];

const VERB_FN = {
    help() {
        print('Säg mer, was du wotsch – i churze Sätz: «lueg», «lueg stärn», «nimm schal», «gib schal schnägg», «red mit rudi», «bruuch stämpel», «öffne dose», «flüg nach iis-mond», «inventar». '
            + 'Bewege: n, s, o, w, ine, use. «tipp» hilft, wenn du nüme wiiter weisch. Oder tipp eifach uf d Chnöpf.', 'help');
    },
    hint() {
        const f = S.flags;
        const t = !f.mission ? 'Red emal mit em Oberelf im Büro (Norde vo de Halle).'
            : !f.stamped ? 'S Flugformular bruucht en Stämpel. Dä liit im Büro.'
            : S.items.stern !== 'inv' ? 'Am Galaxierand isch es dunkel. Wie wär’s mit emne lüüchtende Stärn vom Christbaum?'
            : !f.schnaegg ? 'De Schnägg uf em Iis-Mond früürt. Villicht hät d Garderobe öppis Warms?'
            : S.items.paeckli !== 'inv' ? 'S Päckli liit jetzt frei im Krater.'
            : S.items.koordinate !== 'inv' ? (S.items.nummer === 'inv' ? (f.doseOpen ? 'De Blorb nimmt nur Nummere – und er hät Hunger.' : 'Hesch d Guetzlidose scho offe gmacht?') : 'Ohni Wartenummer seit de Blorb gar nüt. Uf Bürokratia git’s en Automat.')
            : 'Flüg mit de Koordinate an Galaxierand und bring s Päckli zum Nova!';
        print('💡 ' + t, 'help');
    },
    inv() {
        const inv = Object.keys(ITEMS).filter(has);
        print(inv.length ? 'Du treisch: ' + inv.map(id => ITEMS[id].name).join(', ') + '.' : 'Dini Täsche sind läär – bis uf es paar Guetzli-Brösmeli.');
    },
    wait() { print(pick(['Du wartesch. Irgendwo lüütet es Glöggli.', 'D Ziit vergaht. Mitternacht chunnt nöcher.'])); },
    look(rest) {
        if (!rest.length) { describe(); return; }
        const [id] = findItems(rest);
        if (!id) {
            if (rest.includes('schlitte') && ['rampe', 'mond', 'amt', 'rand', 'schlitte'].includes(S.room)) { print('De Rakete-Schlitte: rot lackiert, Kufe us Titan, und es Navi, wo nur Wiehnachtslieder spielt.'); return; }
            print('So öppis gsehsch da nöd.'); return;
        }
        print(val(ITEMS[id].desc));
    },
    take(rest) {
        if (rest[0] === 'alles') { const ids = Object.keys(ITEMS).filter(id => here(id) && ITEMS[id].take); if (!ids.length) { print('Da hät’s nüt zum Mitnäh.'); return; } ids.forEach(id => takeItem(id)); return; }
        if (rest.includes('nummer') && S.room === 'amt' && S.items.nummer !== 'amt' && S.items.nummer !== 'inv') { print('De Automat isch läär.'); return; }
        const [id] = findItems(rest);
        if (!id) { print('Das gseh-n-ich da nöd.'); return; }
        if (has(id)) { print('Das hesch scho.'); return; }
        takeItem(id);
    },
    drop(rest) {
        const [id] = findItems(rest);
        if (!id || !has(id)) { print('Das hesch gar nöd.'); return; }
        S.items[id] = S.room;
        print(`Du leisch ${ITEMS[id].name} ab.`);
        chips();
    },
    eat(rest) {
        const [id] = findItems(rest);
        if (id === 'zimtstern' && has(id)) { print('Du wettsch grad abiisse … aber denn dänksch: De chönnt no nützlich sii. Du hebsch di zrugg.'); return; }
        print(pick(['Das isch nöd ässbar.', 'Lieber nöd.']));
    },
    open(rest) {
        const [id] = findItems(rest);
        if (id === 'dose') {
            if (S.flags.doseOpen) { print('D Dose isch scho offe.'); return; }
            S.flags.doseOpen = true;
            S.items.zimtstern = has('dose') ? 'inv' : S.room;
            print('Mit emne «Plopp» gaht d Dose uf. Drin liit en einzige, perfekte Zimtstern' + (has('dose') ? ' – du nimmsch en.' : '.'));
            chips();
            return;
        }
        if (id === 'paeckli') { print('Nüt da! Das Päckli isch für s Nova. Wiehnachtsgsetz Paragraph 1.'); return; }
        print('Das lat sich nöd öffne.');
    },
    use(rest) {
        let ids = findItems(rest);
        // "stämpel formular" written with the verb
        if (!ids.includes('stempel') && has('stempel')) ids = ['stempel', ...ids];
        if (ids[0] === 'stempel') {
            if (!has('stempel')) { print('Du muesch de Stämpel zerscht näh.'); return; }
            if (!has('formular')) { print('Du stämplisch dir sälber uf d Hand. «GENEHMIGT.» Nützt aber nüt – du bruuchsch es Formular.'); return; }
            if (S.flags.stamped) { print('S Formular isch scho gstämplet. Doppelt stämple isch uf em Nordpol verbote.'); return; }
            S.flags.stamped = true;
            print('*Ka-tschunk!* S Flugformular isch jetzt offiziell GENEHMIGT.');
            award(5, 'Formular gstämplet');
            return;
        }
        if (ids[0] === 'stern') { print(S.room === 'rand' ? 'De Stärn lüüchtet hell – du gsehsch alles.' : 'De Stärn lüüchtet warm i dinere Hand.'); return; }
        if (ids[0] === 'schal') { VERB_FN.give(rest); return; }
        print('Wie söll ich das bruuche?');
    },
    give(rest) {
        const ids = findItems(rest);
        const thing = ids.find(id => has(id));
        const who = ids.find(id => ITEMS[id].person && here(id));
        if (!thing) { print('Was wottsch verschenke? Du muesch es zerscht ha.'); return; }
        if (!who) { print('Wem wottsch das gä? (z.B. «gib schal schnägg»)'); return; }
        give(thing, who);
    },
    talk(rest) {
        let [id] = findItems(rest).filter(i => ITEMS[i].person);
        if (!id) id = Object.keys(ITEMS).find(i => ITEMS[i].person && here(i));
        if (!id) { print('Da isch niemer zum Rede. Du redsch es bitzli mit dir sälber.'); return; }
        talk(id);
    },
    go(rest) {
        const d = rest.map(w => DIR_WORDS[w]).find(Boolean);
        if (!d) { print('Wohäre? (n, s, o, w, ine, use)'); return; }
        const r = ROOMS[S.room];
        const to = r.exits[d] === undefined ? undefined : val(r.exits[d]);
        if (to === undefined) { print(pick(['Det gaht’s nöd wiiter.', 'E Wand. Sehr wiihnachtlich, aber e Wand.'])); return; }
        if (to === null) { print(r.blocked || 'Det gaht’s nöd wiiter.'); return; }
        S.room = to;
        Sound.note(330, 0, 0.05, 0.04, 'triangle');
        describe();
        if (to === 'rand' && !S.flags.rand) { S.flags.rand = true; award(10, 'am Galaxierand aacho'); }
    },
    fly(rest) {
        if (S.room !== 'schlitte') { print('Fliege chasch nur im Rakete-Schlitte. (Und nei, mit de Ärm flattere zählt nöd.)'); return; }
        const dest = Object.keys(PLACES).find(id => PLACES[id].words.some(w => rest.includes(w) || rest.join('-') === w || rest.join('') === w.replace('-', '')));
        if (!dest) { print('RUDI-3000: «Ziil? Ich kenne: ' + Object.keys(PLACES).filter(known).map(id => PLACES[id].name).join(', ') + '.»'); return; }
        if (!S.flags.stamped) { print('RUDI-3000: «Kei gstämplets Flugformular, kei Start. Vorschrift isch Vorschrift. Ich bi en Computer, kei Anarchist.»'); return; }
        if (!known(dest)) { print('RUDI-3000: «Galaxierand? Ohni Koordinate find ich das nöd. Ich bi gnial, aber nöd hellseherisch.»'); return; }
        if (dest === S.at) { print('RUDI-3000: «Mir sind scho da. Gratuliere zur Reis vo null Kilometer.»'); return; }
        S.at = dest;
        Sound.note(200, 0, 0.8, 0.08, 'sawtooth', 900);
        print(pick(['De Schlitte schüüsst dur d Stärne. RUDI-3000 spielt «Stille Nacht» uf Techno.', 'WUUUSCH! Galaxie, Nebel, en verwirrte Komet – und scho bisch da.', 'Hyper-Zimt-Antrieb: aktiviert. D Stärne wärded zu Striche.']));
        print(`Landig ${PLACES[dest].where}.`);
        if (!S.flags.launched) { S.flags.launched = true; award(5, 'erschte Start'); }
        chips();
    },
};

function known(id) { return id === 'nordpol' || id === 'mond' || id === 'amt' || (id === 'rand' && has('koordinate')); }

function takeItem(id) {
    const it = ITEMS[id];
    const t = val(it.take);
    if (!t || it.fixed) { print(it.person ? `${it.name} lat sich nöd iipacke.` : 'Das isch z schwer oder fescht montiert.'); return; }
    if (t !== true) { print(t); return; }
    S.items[id] = 'inv';
    print(`Gno: ${it.name}.`);
    if (id === 'stern' && !S.flags.stern) { S.flags.stern = true; print('Du chlätterisch uf de Christbaum und schruubsch de Stärn ab. Er lüüchtet warm i dinere Hand.'); award(10, 'Liecht für d Reis'); }
    if (id === 'paeckli' && !S.flags.paeckli) { S.flags.paeckli = true; award(15, 's Päckli gfunde'); }
    if (id === 'nummer' && !S.flags.nummer) { S.flags.nummer = true; print('De Automat surret. Nummer 24 – grad dini!'); award(5, 'Wartenummer'); }
    if (id === 'dose' && S.flags.doseOpen && S.items.zimtstern === S.room) S.items.zimtstern = 'inv';
    chips();
}

function give(thing, who) {
    if (who === 'schnaegg' && thing === 'schal') {
        S.items.schal = null;
        S.flags.schnaegg = true;
        print('Du leisch em Schnee-Schnägg de Schal um. Er hört uf schlottere, lächlet (Schnägge chönd lächle!) und schlüüft gmüetlich uf d Siite. S Päckli isch frei!');
        award(10, 'de Schnägg wärmt sich');
        chips();
        return;
    }
    if (who === 'blorb') {
        if (thing === 'nummer') {
            S.items.nummer = null;
            S.flags.blorbNummer = true;
            print('Blorb nimmt d Nummer, stämplet si drümal und seit: «Nummer 24. Aalige?» – Du fragsch nach de Koordinate vom Galaxierand. «Formular 9-Z, Abteilig 3, Wartezyt 400 Jahr», seit er. Denn chnurrt sin Mage luut. «… usser, es hett öpper es Guetzli für mini Pause.»');
            return;
        }
        if (thing === 'zimtstern') {
            if (!S.flags.blorbNummer) { print('Blorb: «Bstächig ohni Wartenummer? Wo chäme mer da hi!» Er schüttlet alli drü Chöpf. Zerscht e Nummer näh.'); return; }
            S.items.zimtstern = null;
            S.items.koordinate = 'inv';
            print('Blorbs füf Auge lüüchted. Er isst de Zimtstern i eim Biss, stämplet öppis mit allne sächs Händ und schiebt dir e Charte übere. «D Koordinate vom Galaxierand. Schöni Feschttäg!»');
            award(5, 'Blorb isch zfriede');
            award(10, 'Koordinate becho');
            return;
        }
        print('Blorb: «Das isch kei gültigs Dokument.»');
        return;
    }
    if (who === 'nova' && thing === 'paeckli') { win(); return; }
    if (who === 'nova') { print('S Nova luegt höflich, aber das isch nöd das, wo’s sich gwünscht hät.'); return; }
    if (who === 'rudi') { print('RUDI-3000: «Ich bi en Computer. Ich bruuch kei ' + ITEMS[thing].name + '. Ich bruuch Respäkt.»'); return; }
    if (who === 'oberelf') { print('Fridolin: «Danke, aber das bruuchsch du meh als ich. Und jetzt hopp, Mitternacht chunnt!»'); return; }
    print(`${ITEMS[who].name} wott das nöd.`);
}

function talk(id) {
    const f = S.flags;
    if (id === 'oberelf') {
        if (!f.mission) {
            f.mission = true;
            S.items.formular = 'inv';
            print('Fridolin: «Ah, de neu Lehrling! Katastrophe! Es Päckli für s Nova am Rand vo de Galaxie isch falsch adressiert worde und uf em Iis-Mond glandet. Hol’s und bring’s bis Mitternacht zum Nova – suscht hät das Chind kei Wiehnachte!»');
            print('Er drückt dir es Formular i d Hand. «S Flugformular 24-B. Ohni Stämpel startet de RUDI nöd – er isch echli … pingelig.»');
            award(5, 'Uftrag übernoh');
            chips();
            return;
        }
        print(pick(['Fridolin: «Vergiss nöd: Ohni Stämpel kei Start!»', 'Fridolin: «Am Galaxierand isch’s dunkel wie im Chohlechäller. Nimm Liecht mit!»', 'Fridolin: «Mitternacht, Lehrling. MITTERNACHT!»']));
        return;
    }
    if (id === 'rudi') {
        print(f.stamped
            ? 'RUDI-3000: «Formular gstämplet. Bewundernswert. Ziil: ' + Object.keys(PLACES).filter(known).map(p => PLACES[p].name).join(', ') + '. Säg «flüg nach …».»'
            : 'RUDI-3000: «Grüessech. Ich bi RUDI-3000, de intelligentischti Schlitte vo de Milchstrass. Ohni gstämplets Flugformular rühr ich kei Kufe.»');
        return;
    }
    if (id === 'schnaegg') { print(f.schnaegg ? 'De Schnägg: «Sooo warm … danke!»' : 'De Schnägg klappert mit de Zäh (wo hät en Schnägg Zäh?): «S-s-so ch-ch-chalt …»'); return; }
    if (id === 'blorb') { print(f.blorbNummer ? 'Blorb: «Ich ha Hunger. Mini Pause isch scho 300 Jahr überfällig.»' : 'Blorb: «Ohni Wartenummer red ich nöd. Nöd emal über s Wätter.»'); return; }
    if (id === 'nova') { print(S.done ? 'Nova: «Danke, danke, danke!»' : S.items.paeckli === 'inv' ? 'S Nova luegt dich mit grosse Auge aa: «Bisch du … vom Christchindli?» (Gib em s Päckli!)' : 'Nova: «S Christchindli hät mich sicher vergässe …»'); return; }
}

function win() {
    S.items.paeckli = null;
    S.done = true;
    print('Du gisch em Nova s Päckli. Es riisst s Papier uf – drin isch e Schneechugle mit emne chliine Nordpol. Wenn mer si schüttlet, schneit’s würkli im ganze Zimmer!');
    print('S Nova lacht und umarmt dich. Dusse fanged d Schneemanne aa singe, und RUDI-3000 blinkt sogar es bitzli grüen vor Rüehrig.');
    award(20, 'Wiehnachte grettet');
    Sound.jingle();
    chips();
    save();
    setTimeout(showResult, 2000);
}

const finalScore = () => S.points * 10 + Math.max(0, 300 - S.moves * 2);

function showResult() {
    const sc = finalScore();
    const best = store.get('galaxiePost.best', 0);
    if (sc > best) store.set('galaxiePost.best', sc);
    $('overScore').textContent = `${fmt(sc)} Pünkt`;
    $('overText').textContent = `${S.points}/${MAX_POINTS} Abentüür-Pünkt i ${S.moves} Züüg. Je weniger Züüg, desto meh Bonus.`;
    showOverlay($('overOverlay'));
    Kit.Scores.show($('overScores'), 'galaxie-post', sc, S.points);
}

function updateHud() {
    $('hudPoints').textContent = `${S.points}/${MAX_POINTS}`;
    $('hudMoves').textContent = S.moves;
    $('hudPlace').textContent = PLACES[S.at].name;
}

function save() { store.set(SAVE, S); }

function newGame() {
    S = fresh();
    out.textContent = '';
    showOverlay(null);
    print('🎄 GALAXIE-PÄCKLIPOST 🎄', 'title');
    print('Es isch de 24. Dezämber, Viertel ab nüüni am Abig. Du bisch de jüngscht Lehrling i de Intergalaktische Päcklipost vom Christchindli. Hüt isch dis erschte Schicht – was söll scho schiefgah?');
    describe();
    print('(Tipp: «hilf» zeigt d Befähl, «tipp» hilft bim Fescht-Hange.)', 'help');
    updateHud();
    save();
}

// ---------------------------------------------------------------------------
$('form').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('cmd').value;
    $('cmd').value = '';
    run(v);
});
document.querySelectorAll('[data-cmd]').forEach(b => b.addEventListener('click', () => {
    const c = b.dataset.cmd;
    if (c.endsWith(' ')) { $('cmd').value = c; $('cmd').focus(); } else run(c);
}));
$('playBtn').addEventListener('click', () => { showOverlay(null); if (!S || !S.log.length) newGame(); $('cmd').focus({ preventScroll: true }); });
$('againBtn').addEventListener('click', newGame);
$('restartBtn').addEventListener('click', () => { if (confirm('Abentüür vo vorne aafange?')) newGame(); });
$('closeBtn').addEventListener('click', () => showOverlay(null));

Kit.init();
S = store.get(SAVE, null);
if (S && S.items && S.log) {
    for (const [t, c] of S.log) render(t, c);
    chips();
    updateHud();
    $('playBtn').textContent = '▶ Wiiterspiele';
} else S = null;
if (!S) { S = fresh(); updateHud(); }
