// Rätsel-Chischte – riddles, trick questions and Christmas riddles with four answers and an explanation.
'use strict';

// [riddle, right, wrong, wrong, wrong, explanation, kind]   kind: w = Wiehnacht, d = Dänk-Rätsel, f = Fangfrog, s = Wortspiel
const RIDDLES = [
    ['Ich habe Zähne, kann aber nicht beissen. Was bin ich?', 'Ein Kamm', 'Eine Gabel', 'Eine Bürste', 'Ein Löffel', 'Ein Kamm hat viele «Zähne» – beissen kann er trotzdem nicht.', 'd'],
    ['Was wird nass, während es trocknet?', 'Ein Handtuch', 'Ein Regenschirm', 'Ein Schwamm', 'Eine Pfütze', 'Das Handtuch trocknet dich ab und wird dabei selbst nass.', 'd'],
    ['Ich habe einen Hals, aber keinen Kopf. Was bin ich?', 'Eine Flasche', 'Eine Giraffe', 'Ein Schal', 'Ein Pullover', 'Eine Flasche hat einen Flaschenhals – aber keinen Kopf.', 'd'],
    ['Ich habe Zeiger, aber keine Finger, und ein Gesicht, aber keine Nase. Was bin ich?', 'Eine Uhr', 'Ein Kompass', 'Ein Spiegel', 'Ein Bild', 'Die Uhr hat Zeiger und ein Zifferblatt – ihr «Gesicht».', 'd'],
    ['Ich habe ein Auge, kann aber nicht sehen. Was bin ich?', 'Eine Nähnadel', 'Ein Knopf', 'Eine Kartoffel', 'Ein Sturm', 'Durch das Nadelöhr – das «Auge» der Nadel – fädelt man den Faden.', 'd'],
    ['Je mehr du davon wegnimmst, desto grösser wird es. Was ist es?', 'Ein Loch', 'Ein Kuchen', 'Ein Schneemann', 'Ein Geheimnis', 'Je mehr Erde du aus einem Loch nimmst, desto grösser wird es.', 'd'],
    ['Es gehört dir, aber andere benutzen es viel öfter als du. Was ist es?', 'Dein Name', 'Dein Velo', 'Dein Telefon', 'Dein Zimmer', 'Andere sagen deinen Namen viel öfter als du selbst.', 'd'],
    ['Ich habe ein Bett, schlafe aber nie, und eine Mündung, rede aber nie. Was bin ich?', 'Ein Fluss', 'Ein Hotel', 'Ein Krokodil', 'Ein Kissen', 'Ein Fluss hat ein Flussbett und eine Mündung.', 'd'],
    ['Was kann man brechen, ohne es je anzufassen?', 'Ein Versprechen', 'Ein Glas', 'Ein Ast', 'Ein Bein', 'Ein Versprechen bricht man mit Worten oder Taten – nicht mit den Händen.', 'd'],
    ['Was wird kürzer, je länger es brennt?', 'Eine Kerze', 'Ein Feuerwerk', 'Ein Streichholzbriefchen', 'Ein Cheminée', 'Die Kerze brennt herunter und wird dabei immer kürzer.', 'w'],
    ['Was geht durch eine Fensterscheibe, ohne sie zu zerbrechen?', 'Das Licht', 'Ein Schneeball', 'Der Wind', 'Ein Vogel', 'Licht scheint durchs Glas, ohne es zu beschädigen.', 'd'],
    ['Was ist schwerer: ein Kilo Federn oder ein Kilo Eisen?', 'Beide sind gleich schwer', 'Das Eisen', 'Die Federn', 'Kommt aufs Wetter an', 'Ein Kilo ist ein Kilo – egal, woraus.', 'f'],
    ['Wie viele Monate haben 28 Tage?', 'Alle zwölf', 'Nur einer', 'Zwei', 'Keiner', 'Jeder Monat hat mindestens 28 Tage – der Februar nur genau so viele.', 'f'],
    ['Wenn man mich füttert, wachse ich. Gibt man mir Wasser, sterbe ich. Was bin ich?', 'Das Feuer', 'Eine Pflanze', 'Ein Hund', 'Ein Kaktus', 'Feuer wird mit Holz «gefüttert» und mit Wasser gelöscht.', 'd'],
    ['Ich bin höher als jeder Baum, habe Wurzeln, die niemand sieht, und wachse doch nie. Was bin ich?', 'Ein Berg', 'Ein Kirchturm', 'Eine Wolke', 'Ein Riese', 'Berge sind tief im Fels verankert und werden nicht grösser.', 'd'],
    ['Was ist immer vor dir, aber du kannst es nie sehen?', 'Die Zukunft', 'Deine Nase', 'Der Horizont', 'Dein Schatten', 'Die Zukunft liegt immer vor dir – sehen kannst du sie nicht.', 'd'],
    ['Ich reise um die ganze Welt und bleibe doch immer in meiner Ecke. Was bin ich?', 'Eine Briefmarke', 'Ein Koffer', 'Ein Flugzeug', 'Eine Postkarte', 'Die Briefmarke klebt in der Ecke des Briefs – und reist mit ihm.', 'd'],
    ['Am Morgen gehe ich auf vier Beinen, am Mittag auf zwei und am Abend auf drei. Wer bin ich?', 'Der Mensch', 'Eine Katze', 'Ein Tisch', 'Ein Storch', 'Das alte Rätsel der Sphinx: Baby krabbelt, Erwachsener geht, im Alter mit Stock.', 'd'],
    ['Wenn es regnet, gehe ich auf; scheint die Sonne, bleibe ich zu. Was bin ich?', 'Ein Regenschirm', 'Eine Blume', 'Ein Fenster', 'Ein Zelt', 'Den Regenschirm spannt man nur bei Regen auf.', 'd'],
    ['Wer mich macht, sagt es nicht. Wer mich nimmt, kennt mich nicht. Wer mich kennt, nimmt mich nicht. Was bin ich?', 'Falschgeld', 'Ein Geschenk', 'Ein Geheimnis', 'Ein Brief', 'Fälscher schweigen, wer Falschgeld erkennt, nimmt es nicht an.', 'd'],
    ['Ich habe Städte, aber keine Häuser, Wälder, aber keine Bäume, und Wasser, aber keine Fische. Was bin ich?', 'Eine Landkarte', 'Ein Globus aus Schokolade', 'Ein Traum', 'Ein Gemälde', 'Auf einer Landkarte ist alles nur eingezeichnet.', 'd'],
    ['Ich habe viele Blätter, bin aber kein Baum. Was bin ich?', 'Ein Buch', 'Ein Salat', 'Ein Kartenspiel', 'Ein Rasen', 'Ein Buch hat Blätter aus Papier.', 'd'],
    ['Was wird mehr, wenn man es teilt?', 'Die Freude', 'Ein Kuchen', 'Das Geld', 'Die Schokolade', 'Geteilte Freude ist doppelte Freude – ein geteilter Kuchen wird kleiner.', 'd'],
    ['Was steigt und steigt und kommt nie mehr herunter?', 'Das Alter', 'Ein Ballon', 'Ein Lift', 'Der Rauch', 'Man wird jedes Jahr älter, nie jünger.', 'd'],
    ['Welcher Hahn kräht nie?', 'Der Wasserhahn', 'Der Güggel', 'Der Auerhahn', 'Der Truthahn', 'Der Wasserhahn heisst nur so – krähen kann er nicht.', 's'],
    ['Welche Birne kann man nicht essen?', 'Die Glühbirne', 'Die Williamsbirne', 'Die Dörrbirne', 'Die Kochbirne', 'Die Glühbirne gibt Licht – essbar ist sie nicht.', 's'],
    ['Welcher Ring ist nicht rund?', 'Der Hering', 'Der Ehering', 'Der Boxring', 'Der Schlüsselring', 'Im Hering steckt «Ring» – aber er ist ein Fisch.', 's'],
    ['Welches Schloss kann man nie besichtigen?', 'Ein Luftschloss', 'Das Schloss Chillon', 'Ein Velo-Schloss', 'Ein Sandschloss', 'Luftschlösser gibt es nur in Träumen.', 's'],
    ['Welcher Stern leuchtet nicht am Himmel, schmeckt aber nach Zimt?', 'Der Zimtstern', 'Der Polarstern', 'Der Abendstern', 'Der Komet', 'Zimtsterne backt man im Advent.', 'w'],
    ['Ein Bauer hat 17 Schafe. Alle ausser 9 laufen davon. Wie viele bleiben?', '9', '8', '17', '0', '«Alle ausser 9» heisst: 9 bleiben.', 'f'],
    ['Du überholst bei einem Rennen den Zweiten. Auf welchem Platz bist du jetzt?', 'Auf dem zweiten', 'Auf dem ersten', 'Auf dem dritten', 'Das kommt drauf an', 'Wer den Zweiten überholt, nimmt seinen Platz ein – der Erste ist immer noch vorn.', 'f'],
    ['Marias Vater hat fünf Töchter: Lala, Lele, Lili, Lolo und …?', 'Maria', 'Lulu', 'Lala', 'Lila', 'Es sind Marias Vaters Töchter – also heisst die fünfte Maria.', 'f'],
    ['Wie oft kann man 1 von 10 abziehen?', 'Einmal', 'Zehnmal', 'Neunmal', 'Unendlich oft', 'Nach dem ersten Mal ziehst du 1 von 9 ab, nicht mehr von 10.', 'f'],
    ['Ein Flugzeug stürzt genau auf der Grenze zwischen zwei Ländern ab. Wo werden die Überlebenden begraben?', 'Gar nicht', 'Im Land des Piloten', 'Im grösseren Land', 'Auf der Grenze', 'Überlebende begräbt man nicht!', 'f'],
    ['Wie viele Tiere jeder Art nahm Mose mit auf die Arche?', 'Keine – das war Noah', 'Zwei', 'Sieben', 'Eines', 'Nicht Mose, sondern Noah baute die Arche.', 'f'],
    ['Welches Wort wird immer falsch geschrieben, auch wenn man es richtig schreibt?', '«falsch»', '«richtig»', '«immer»', '«Wort»', 'Das Wort «falsch» schreibt man eben f-a-l-s-c-h.', 's'],
    ['Ich bin leichter als eine Feder, doch selbst der Stärkste kann mich nicht lange halten. Was bin ich?', 'Der Atem', 'Eine Seifenblase', 'Ein Gedanke', 'Eine Schneeflocke', 'Den Atem kann niemand lange anhalten.', 'd'],
    ['Was kann man fangen, aber nicht werfen?', 'Einen Schnupfen', 'Einen Ball', 'Einen Fisch', 'Einen Schneeball', 'Einen Schnupfen «fängt» man sich ein – werfen kann man ihn nicht.', 'd'],
    ['Was steht genau in der Mitte von Paris?', 'Das R', 'Der Eiffelturm', 'Die Seine', 'Notre-Dame', 'P-A-R-I-S: in der Mitte steht das R.', 's'],
    ['Was ist das Ende von allem?', 'Das M', 'Der Tod', 'Die Nacht', 'Das Universum', '«allem» endet mit M.', 's'],
    ['Ich habe 21 Augen, kann aber nichts sehen. Was bin ich?', 'Ein Spielwürfel', 'Ein Kartoffelsack', 'Ein Pfau', 'Ein Sieb', '1 + 2 + 3 + 4 + 5 + 6 = 21 Augen.', 'd'],
    ['Ich habe einen Daumen und vier Finger, lebe aber nicht. Was bin ich?', 'Ein Handschuh', 'Ein Roboter', 'Eine Gabel', 'Ein Ahornblatt', 'Der Handschuh hat Platz für Daumen und Finger.', 'w'],
    ['In welchem Monat reden die Leute am wenigsten?', 'Im Februar', 'Im Dezember', 'Im August', 'Im Juli', 'Der Februar ist der kürzeste Monat.', 'f'],
    ['Ich bin voller Löcher und halte doch Wasser. Was bin ich?', 'Ein Schwamm', 'Ein Sieb', 'Ein Netz', 'Ein Käse', 'Ein Schwamm saugt Wasser in seine vielen Löcher.', 'd'],
    ['Ich bin schwarz, wenn ich sauber bin, und weiss, wenn ich schmutzig bin. Was bin ich?', 'Eine Wandtafel', 'Ein Schneemann', 'Ein Kaminfeger', 'Eine Katze', 'Kreide macht die schwarze Wandtafel weiss.', 'd'],
    ['Ein Mann geht ohne Schirm und Hut durch den Regen, doch kein Haar auf seinem Kopf wird nass. Wie geht das?', 'Er hat eine Glatze', 'Es regnet nur leicht', 'Er rennt sehr schnell', 'Er hat Haargel', 'Ohne Haare werden auch keine nass.', 'f'],
    ['Ich spreche ohne Mund und höre ohne Ohren. Im Gebirge antworte ich dir. Was bin ich?', 'Das Echo', 'Ein Funkgerät', 'Ein Papagei', 'Der Wind', 'Das Echo wirft deine Rufe von den Bergwänden zurück.', 'd'],
    ['Je mehr es davon gibt, desto weniger siehst du. Was ist es?', 'Die Dunkelheit', 'Das Licht', 'Die Brillen', 'Die Sterne', 'Je dunkler es wird, desto weniger erkennst du.', 'd'],
    ['Was hat vier Beine und kann trotzdem nicht laufen?', 'Ein Tisch', 'Ein Hund', 'Ein Pferd', 'Ein Käfer', 'Der Tisch steht auf vier Beinen still.', 'd'],
    // Christmas riddles
    ['Im Sommer und im Winter bin ich grün, im Dezember stehe ich in der Stube und trage Lichter. Was bin ich?', 'Der Christbaum', 'Ein Kaktus', 'Ein Kranz', 'Eine Zimmerpalme', 'Die Tanne bleibt grün und wird zum Christbaum geschmückt.', 'w'],
    ['Ich komme am 6. Dezember mit Rute und Sack, begleitet vom Schmutzli. Wer bin ich?', 'Der Samichlaus', 'Das Christkind', 'Der Osterhase', 'Der Böögg', 'Der Samichlaus besucht die Kinder am Chlaustag.', 'w'],
    ['Ich bin aus Teig, habe Rosinenaugen und manchmal eine Tonpfeife. Wer bin ich?', 'Der Grittibänz', 'Der Lebkuchenmann', 'Der Zopf', 'Der Weggli-Mann', 'Den Grittibänz gibts rund um den Chlaustag.', 'w'],
    ['Meine Nase ist eine Karotte, meine Augen sind aus Kohle. Wird es warm, verschwinde ich. Wer bin ich?', 'Der Schneemann', 'Der Hase', 'Die Vogelscheuche', 'Der Samichlaus', 'Der Schneemann schmilzt, sobald es warm wird.', 'w'],
    ['Ich habe 24 Türchen, aber kein einziges Haus. Was bin ich?', 'Der Adventskalender', 'Ein Hotel', 'Ein Bahnhof', 'Ein Puppenhaus', 'Jeden Tag im Dezember öffnet man ein Türchen.', 'w'],
    ['Keine von uns gleicht der anderen. Wir fallen aus den Wolken und schmelzen auf deiner Hand. Was sind wir?', 'Schneeflocken', 'Regentropfen', 'Sternschnuppen', 'Hagelkörner', 'Jede Schneeflocke ist einzigartig.', 'w'],
    ['Ich trage ein Geweih, lebe im hohen Norden und ziehe in Geschichten einen fliegenden Schlitten. Wer bin ich?', 'Das Rentier', 'Der Steinbock', 'Der Elch', 'Der Hirsch aus dem Wald', 'Rentiere ziehen in vielen Geschichten den Schlitten.', 'w'],
    ['Jeden Adventssonntag wird eine von uns mehr angezündet, bis wir zu viert leuchten. Wo stehen wir?', 'Auf dem Adventskranz', 'Auf dem Christbaum', 'Im Cheminée', 'Auf der Torte', 'Vier Kerzen für vier Adventssonntage.', 'w'],
    ['Ich bin ein Häuschen, an dem man knabbern kann. Im Märchen wohnt eine Hexe in mir. Was bin ich?', 'Das Lebkuchenhaus', 'Das Iglu', 'Die Waldhütte', 'Das Vogelhaus', 'Aus dem Märchen von Hänsel und Gretel.', 'w'],
    ['Ich bin rund, glänze am Baum und gehe kaputt, wenn ich herunterfalle. Was bin ich?', 'Eine Christbaumkugel', 'Ein Apfel', 'Ein Schneeball', 'Eine Seifenblase', 'Die Glaskugel zerbricht beim Fallen.', 'w'],
    ['Man packt mich ein, damit man mich wieder auspacken kann. Was bin ich?', 'Ein Geschenk', 'Ein Pausenbrot', 'Ein Koffer', 'Ein Schneemann', 'Geschenke werden verpackt, damit das Auspacken Spass macht.', 'w'],
    ['Ich wärme dich am Markt, bin rot und dampfe, aber Kinder dürfen mich nicht trinken. Was bin ich?', 'Glühwein', 'Punsch für Kinder', 'Heisse Schokolade', 'Tee', 'Glühwein enthält Alkohol – für Kinder gibts Kinderpunsch.', 'w'],
    ['Ich bin heiss, braun, komme aus der Pfanne am Märt und man schält mich, bevor man mich isst. Was bin ich?', 'Eine Marroni', 'Eine Mandel', 'Eine Bratwurst', 'Eine Kartoffel', 'Heissi Marroni schält man aus der Schale.', 'w'],
    ['Wir sind zwei, gehören zusammen, wärmen deine Füsse und verschwinden oft einzeln in der Waschmaschine. Was sind wir?', 'Socken', 'Finken', 'Skischuhe', 'Handschuhe', 'Immer fehlt eine Socke nach dem Waschen …', 'w'],
];

const ROUND = 10, TIME = 30;
if (typeof module !== 'undefined') module.exports = { RIDDLES };

if (typeof window !== 'undefined') (() => {
    const { $, store, fmt, Sound, showOverlay, vibrate } = Kit;
    const GAME = 'raetsel-chischte';
    const KIND = { w: '🎄 Wiehnachts-Rätsel', d: '🤔 Dänk-Rätsel', f: '🪤 Fangfrog', s: '🔤 Wortspiel' };
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

    let game = null;
    const best = () => store.get('raetsel.best', 0);

    // riddles seen recently come last, so a new round brings new ones
    function pickRound() {
        const seen = store.get('raetsel.seen', []);
        const fresh = shuffle(RIDDLES.filter(r => !seen.includes(r[0]))), old = shuffle(RIDDLES.filter(r => seen.includes(r[0])));
        const list = fresh.concat(old).slice(0, ROUND);
        store.set('raetsel.seen', seen.concat(list.map(r => r[0])).slice(-Math.floor(RIDDLES.length * 0.7)));
        return list;
    }

    function start() {
        game = { list: pickRound(), i: -1, score: 0, right: 0, streak: 0, log: [] };
        showOverlay(null);
        next();
    }

    function next() {
        game.i++;
        if (game.i >= ROUND) return finish();
        const r = game.list[game.i];
        const opts = shuffle([1, 2, 3, 4]);
        game.cur = { r, opts, tries: 0, done: false, time: TIME, hint: false };
        $('qNum').textContent = `Rätsel ${game.i + 1} vo ${ROUND}`;
        $('qKind').textContent = KIND[r[6]];
        $('riddle').textContent = r[0];
        const box = $('opts');
        box.innerHTML = '';
        opts.forEach((o, k) => {
            const b = document.createElement('button');
            b.className = 'opt';
            b.innerHTML = `<span class="key">${'ABCD'[k]}</span>${r[o]}`;
            b.addEventListener('click', () => answer(k));
            box.appendChild(b);
        });
        $('explain').hidden = true;
        $('nextBtn').hidden = true;
        $('hintBtn').disabled = false;
        hud();
    }

    function answer(k) {
        const c = game && game.cur;
        if (!c || c.done) return;
        const btn = $('opts').children[k];
        if (!btn || btn.disabled) return;
        if (c.opts[k] === 1) {
            const pts = (c.tries === 0 ? 100 + Math.ceil(c.time) * 2 : 40) - (c.hint ? 30 : 0) + (game.streak ? 15 * game.streak : 0);
            game.score += Math.max(10, pts); game.right++; game.streak++;
            btn.classList.add('right');
            Sound.chime(); vibrate(20);
            reveal(true, `✅ Richtig! +${Math.max(10, pts)}`);
        } else {
            c.tries++;
            btn.disabled = true; btn.classList.add('wrong');
            game.streak = 0;
            Sound.note(196, 0, 0.2, 0.1, 'square', 130); vibrate([30, 30, 30]);
            if (c.tries >= 2) reveal(false, '❌ Leider nöd.');
        }
        hud();
    }

    function hint() {
        const c = game && game.cur;
        if (!c || c.done || c.hint) return;
        c.hint = true;
        // remove one wrong answer
        const btns = [...$('opts').children];
        const wrong = btns.filter((b, j) => c.opts[j] !== 1 && !b.disabled);
        if (wrong.length) { const b = wrong[Math.floor(Math.random() * wrong.length)]; b.disabled = true; b.classList.add('gone'); }
        $('hintBtn').disabled = true;
        Sound.note(880, 0, 0.08, 0.05, 'triangle');
    }

    function reveal(ok, head) {
        const c = game.cur;
        c.done = true;
        game.log.push(ok);
        if (!ok) game.streak = 0;
        [...$('opts').children].forEach((b, j) => { b.disabled = true; if (c.opts[j] === 1) b.classList.add('right'); });
        const ex = $('explain');
        ex.hidden = false;
        ex.className = 'explain ' + (ok ? 'ok' : 'bad');
        ex.innerHTML = `<b>${head}</b> ${c.r[5]}`;
        $('hintBtn').disabled = true;
        $('nextBtn').hidden = false;
        $('nextBtn').textContent = game.i + 1 < ROUND ? 'Nächschts Rätsel ➜' : 'Uswertig ➜';
        $('nextBtn').focus({ preventScroll: true });
    }

    function finish() {
        const rec = game.score > best();
        if (rec) store.set('raetsel.best', game.score);
        const t = game.right === ROUND ? 'Rätsel-Meister:in! 🧙' : game.right >= 7 ? 'Super! 🌟' : game.right >= 4 ? 'Guet gmacht! 👍' : 'Nomal probiere! 🤔';
        $('overTitle').textContent = rec && game.score ? `${t} Neue Rekord!` : t;
        $('overScore').textContent = `${fmt(game.score)} Pünkt`;
        $('overText').textContent = `${game.right} vo ${ROUND} glöst · ` + game.log.map(x => x ? '🟩' : '🟥').join('');
        Kit.Scores.show($('overScores'), GAME, game.score, game.right);
        game.cur = null;
        showOverlay($('overOverlay'));
        hud();
    }

    function hud() {
        $('hudScore').textContent = fmt(game ? game.score : 0);
        $('hudRight').textContent = game ? `${game.right}/${Math.max(0, game.i + (game.cur && game.cur.done ? 1 : 0))}` : '0/0';
        $('hudStreak').textContent = game ? game.streak : 0;
        $('hudBest').textContent = fmt(best());
    }

    $('playBtn').addEventListener('click', start);
    $('againBtn').addEventListener('click', start);
    $('hintBtn').addEventListener('click', hint);
    $('nextBtn').addEventListener('click', () => { if (game && game.cur && game.cur.done) next(); });
    document.addEventListener('keydown', e => {
        if (e.target.tagName === 'INPUT') return;
        const k = 'abcd'.indexOf(e.key.toLowerCase()), n = '1234'.indexOf(e.key);
        if (game && game.cur && !game.cur.done && (k >= 0 || n >= 0)) answer(k >= 0 ? k : n);
        else if ((e.key === 'Enter' || e.key === ' ') && game && game.cur && game.cur.done) { e.preventDefault(); next(); }
    });

    let last = performance.now();
    function frame(t) {
        const dt = Math.min(0.2, (t - last) / 1000); last = t;
        const c = game && game.cur;
        if (c && !c.done) {
            c.time = Math.max(0, c.time - dt);
            $('timeBar').style.width = `${(c.time / TIME) * 100}%`;
        }
        requestAnimationFrame(frame);
    }

    Kit.init();
    $('count').textContent = RIDDLES.length;
    $('record').textContent = best() ? `Din Rekord: ${fmt(best())} Pünkt` : '';
    hud();
    requestAnimationFrame(frame);
})();
