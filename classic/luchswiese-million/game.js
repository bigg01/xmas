// Die Luchswiese-Million – questions about the Luchswiesen school in Zürich-Schwamendingen for the shared
// quiz-ladder engine (../shared/quiz-ladder.js). Facts: Stadt Zürich (press release June 2022, project page),
// Wikipedia «Schulkreis Schwamendingen», gebrueder-duerst.ch, Baublatt. Add teacher/event questions to the tiers.
'use strict';

// [question, right answer, ...wrong answers] by tier (easy → nerd)
const LUCHS_TIERS = [[
    ['In welchem Zürcher Stadtkreis steht das Schulhaus Luchswiesen?', 'Kreis 12', 'Kreis 11', 'Kreis 9', 'Kreis 6'],
    ['An welcher Strasse steht das Schulhaus Luchswiesen?', 'Glattwiesenstrasse', 'Winterthurerstrasse', 'Dübendorfstrasse', 'Überlandstrasse'],
    ['Welche Hausnummer hat das Schulhaus Luchswiesen?', '86', '68', '12', '57'],
    ['Welche Postleitzahl hat das Schulhaus Luchswiesen?', '8051', '8001', '8050', '8045'],
    ['Wie heisst der zentrale Platz von Schwamendingen mit der Tramhaltestelle?', 'Schwamendingerplatz', 'Paradeplatz', 'Bellevue', 'Central'],
    ['Welcher Fluss steckt im Namen der Glattwiesenstrasse?', 'Die Glatt', 'Die Limmat', 'Die Sihl', 'Die Töss'],
    ['Welches Tier hält das Zürcher Stadtwappen?', 'Ein Löwe', 'Ein Bär', 'Ein Steinbock', 'Ein Adler'],
    ['Welche Farben hat das Zürcher Wappen?', 'Blau und Weiss', 'Rot und Weiss', 'Grün und Weiss', 'Schwarz und Gelb'],
    ['Wie viele Jahre dauert die Primarschule im Kanton Zürich?', '6 Jahre', '4 Jahre', '5 Jahre', '8 Jahre'],
    ['Wie viele Jahre Kindergarten gibt es im Kanton Zürich?', '2 Jahre', '1 Jahr', '3 Jahre', '4 Jahre'],
    ['Was wird am Zürcher Sechseläuten verbrannt?', 'Der Böögg', 'Der Samichlaus', 'Ein Tannenbaum', 'Eine Strohpuppe namens Ueli'],
], [
    ['In welchem Jahr wurde das Schulhaus Luchswiesen fertig gebaut?', '1957', '1934', '1972', '1989'],
    ['Welche Autobahn wurde in Schwamendingen mit einer Einhausung überdeckt?', 'Die A1', 'Die A3', 'Die A4', 'Die A13'],
    ['Bis wann soll die Erweiterung der Schulanlage Luchswiesen fertig sein?', '2028', '2026', '2030', '2035'],
    ['Für wie viele Kinder wird die erweiterte Schule Luchswiesen gebaut?', 'Rund 750', 'Rund 250', 'Rund 1500', 'Rund 400'],
    ['Die Luchswiesen wird eine Tagesschule. Was heisst das?', 'Die Kinder essen über Mittag in der Schule und werden betreut', 'Es gibt nur am Vormittag Schule', 'Es gibt keine Hausaufgaben mehr', 'Auch am Samstag ist Schule'],
    ['Wie heisst der Park auf dem Dach der Autobahn-Einhausung in Schwamendingen?', 'Überlandpark', 'Glattpark', 'Irchelpark', 'Letzipark'],
    ['Welches Quartier gehört zu Schwamendingen?', 'Hirzenbach', 'Wollishofen', 'Enge', 'Höngg'],
    ['Seit welchem Jahr gehört Schwamendingen zur Stadt Zürich?', '1934', '1893', '1957', '1803'],
    ['Wie viele Schulkreise hat die Stadt Zürich?', '7', '5', '9', '12'],
    ['Welcher S-Bahnhof liegt am Rand von Schwamendingen?', 'Stettbach', 'Hardbrücke', 'Enge', 'Stadelhofen'],
    ['Was wird beim Projekt «Lynx» durch das neue Hauptgebäude ersetzt?', 'Die alte Turnhalle', 'Ein Klassentrakt', 'Der Pausenplatz', 'Der Spezialtrakt'],
], [
    ['Welcher Architekt hat das Schulhaus Luchswiesen von 1957 entworfen?', 'Max P. Kollbrunner', 'Le Corbusier', 'Karl Moser', 'Max Bill'],
    ['In welchem Jahr kam zur Schulanlage ein eingeschossiger Pavillon dazu?', '1962', '1957', '1975', '1999'],
    ['Was für ein Pavillon wurde 1999 aufgestellt?', 'Ein «Züri-Modular»-Pavillon', 'Ein Holzchalet', 'Eine Glaspyramide', 'Ein Turm aus Containern'],
    ['Wie viele neue Klassenzimmer bringt der Erweiterungsbau?', '15', '5', '10', '25'],
    ['Wo entsteht bei der Erweiterung die neue Dreifachsporthalle?', 'Unter dem Boden', 'Auf dem Dach', 'Am Ufer der Glatt', 'In der Wohnsiedlung nebenan'],
    ['In welchem Jahr sagten die Stimmberechtigten der Stadt Zürich Ja zur Erweiterung?', '2024', '2020', '2022', '2026'],
    ['Wohin ziehen Kindergärten und Betreuung, damit die Schule wachsen kann?', 'In die benachbarte Wohnsiedlung Luchswiese', 'Ins Schulhaus Hirzenbach', 'In Container auf dem Pausenplatz', 'Ins Hallenbad Oerlikon'],
    ['Wie viele Klassenzimmer hatte das Schulhaus 1957?', '12', '6', '20', '30'],
    ['Welche Teile der alten Schulanlage bleiben beim Projekt «Lynx» stehen?', 'Die zwei Klassentrakte und der Spezialtrakt', 'Nur die Turnhalle', 'Gar nichts', 'Nur der Pavillon von 1999'],
    ['In welchem Jahr gewann das Projekt «Lynx» den Architekturwettbewerb?', '2022', '2018', '2024', '2010'],
    ['Wie viele Klassenzimmer hat der «Züri-Modular»-Pavillon von 1999?', '4', '2', '8', '12'],
], [
    ['Auf welchem Bebauungsplan für Schwamendingen ist die Schulanlage schon eingezeichnet?', 'Auf dem von 1948', 'Auf dem von 1934', 'Auf dem von 1957', 'Auf dem von 1925'],
    ['Wie heisst das Siegerprojekt für die benachbarte Wohnsiedlung Luchswiese?', 'Pergola', 'Lynx', 'Glattblick', 'Wiesenhof'],
    ['Welches Büro hat das Siegerprojekt «Lynx» entworfen?', 'Parameter Architekten', 'Herzog & de Meuron', 'Gigon/Guyer', 'Diener & Diener'],
    ['Welches Landschaftsarchitekturbüro gestaltet beim Projekt «Lynx» die Aussenräume?', 'Rosenmayr Landschaftsarchitektur', 'Vogt Landschaftsarchitekten', 'Hager Partner', 'Studio Vulkan'],
    ['Was trägt beim Projekt «Lynx» zur guten Energiebilanz bei?', 'Eine Photovoltaikanlage auf dem Dach', 'Ein Windrad auf dem Pausenplatz', 'Eine Ölheizung', 'Ein Wasserrad in der Glatt'],
    ['Auf welcher Seite der Schulanlage wird ein Spielplatz für das ganze Quartier erweitert?', 'Auf der Südwestseite', 'Auf der Nordseite', 'Auf der Ostseite', 'Auf dem Dach'],
    ['Was geschah mit der Schulanlage im Inventar der Denkmalpflege?', 'Sie wurde daraus entlassen', 'Sie wurde UNESCO-Welterbe', 'Sie wurde neu aufgenommen', 'Sie wurde abgerissen'],
    ['Welche Form hat die Schulanlage von 1957?', 'Ein U', 'Ein Kreis', 'Ein Stern', 'Ein L'],
    ['In welchem Monat 2024 wurde über die Erweiterung abgestimmt?', 'September', 'März', 'Juni', 'November'],
    ['Was bleibt beim Projekt «Lynx» auf dem Gelände ausdrücklich erhalten?', 'Wertvolle Baumgruppen', 'Die alte Turnhalle', 'Der Parkplatz', 'Das Hallenbad'],
]];

window.QUIZ = {
    game: 'luchswiese-million',
    bestKey: 'luchswieseMillion.best',
    lang: 'de',
    tiers: LUCHS_TIERS,
    pollTitle: '🛝 Der Pausenplatz stimmt ab:',
    helperIcon: '🔑',
    helper: (t, x) => [
        [`Das weiss doch jedes Kind auf dem Pausenplatz: ${x}.`, `${x}, ganz sicher. Ich habe den Schlüssel zu jedem Zimmer!`],
        [`Ich bin ziemlich sicher, es ist ${x}.`, `Wenn ich durchs Schulhaus laufe, denke ich: ${x}.`],
        [`Hmm, da müsste ich im Archiv im Keller nachschauen … ich tippe auf ${x}.`, `Das steht irgendwo in einem alten Ordner. Ich sage ${x}.`],
        [`Puh, das wissen nur die Architekten. Vielleicht ${x}?`, `Ehrlich gesagt: keine Ahnung. Ich würde ${x} sagen, aber ohne Gewähr.`],
    ][t],
    winTitle: 'Luchswiese-Millionär:in! 🏫',
    winText: 'Alle 12 Fragen richtig – du kennst das Schulhaus Luchswiesen wie deine Hosentasche!',
};
