import type { Stufe } from '../buden';
import type { Rng } from '../rng';
import type { Fehler } from './auswahl';
import { auswahlAufgabe, codeAuswahl, euro } from './baukasten';
import { zahlText } from './stellenwert';
import type { AuswahlAufgabe } from './typen';

/** Größenmarkt (KC: Größen und Messen): Geld, Längen, Gewichte, Hohlmaße, Zeit. */

const pickForm = (formen: readonly string[], form: string | undefined, rng: Rng): string => (form && formen.includes(form) ? form : rng.pick([...formen]));

/* ---------- Süßigkeitenkasse ---------- */

const WAREN = ['Zuckerwatte', 'Lolli', 'Popcorn', 'Lebkuchenherz', 'Brezel', 'Apfel im Schokomantel', 'Gummibärchen', 'Limo'];
/** Für Preise ab 5 €: Was kostet auf dem Jahrmarkt so viel? */
const TEURE_WAREN = ['Ein Kuscheltier', 'Eine Fahrkarten-Mappe', 'Ein Leuchtschwert', 'Ein großes Lebkuchenherz', 'Ein Windrad', 'Ein Plüsch-Einhorn'];
const MUENZEN = [200, 100, 50, 20, 10, 5, 2, 1];

/** Betrag gierig in Münzen zerlegen. */
export function muenzen(cent: number): number[] {
  const liste: number[] = [];
  let rest = cent;
  for (const m of MUENZEN) while (rest >= m) {
    liste.push(m);
    rest -= m;
  }
  return liste;
}
const muenzText = (m: number): string => (m >= 100 ? `${m / 100} €` : `${m} ct`);
const muenzenText = (l: readonly number[]): string => l.map(muenzText).join(' + ');

export function baueKasse(stufe: Stufe, rng: Rng, form?: string): AuswahlAufgabe {
  const f = pickForm(stufe === 'bronze' ? ['bezahlen'] : stufe === 'silber' ? ['rueckgeld', 'bezahlen'] : ['einkauf', 'rueckgeld'], form, rng);
  const ware = rng.pick(WAREN);
  if (f === 'bezahlen') {
    const preis = rng.int(3, 9) * 50 + rng.pick([0, 5, 10, 20, 25, 30, 45]);
    const richtig = muenzen(preis);
    return auswahlAufgabe(
      {
        bude: 'kasse', form: f, stufe, text: 'Bezahle passend!', sprechtext: `${ware} kostet ${euro(preis)}. Lege die Münzen passend hin.`,
        antwort: preis, frei: true, schritt: 10, format: (w) => euro(w),
        fehler: [{ wert: preis + 10, fehlerArt: 'sonstige' }, { wert: preis - 5, fehlerArt: 'sonstige' }, { wert: preis + 100, fehlerArt: 'stelle' }],
        kompetenz: 'groessen', dimension: 'sicherheit',
        idee: 'Zähle die Münzen zusammen, mit den großen zuerst. 100 Cent sind 1 Euro.',
        schritte: [`Zum Beispiel: ${muenzenText(richtig)} = ${euro(preis)}`],
        daten: { ware, preis, modus: 'bezahlen', anzeige: 'euro', muenzen: richtig },
      },
      rng,
    );
  }
  if (f === 'rueckgeld') {
    const schein = rng.pick([500, 1000, 2000]);
    const preis = rng.int(Math.ceil(schein / 400), Math.min(schein / 100 - 1, 14)) * 100 + rng.pick([15, 25, 35, 45, 55, 65, 85, 95]);
    const rueck = schein - preis;
    const wareR = preis >= 500 ? rng.pick(TEURE_WAREN) : ware;
    const fehler: Fehler[] = [
      { wert: rueck + 100, fehlerArt: 'uebertrag' },
      { wert: rueck - 10 > 0 ? rueck - 10 : rueck + 20, fehlerArt: 'uebertrag' },
      { wert: Math.floor(schein / 100 - preis / 100) * 100 + (100 - (preis % 100)), fehlerArt: 'uebertrag' },
    ];
    const ergaenzung = Math.ceil(preis / 100) * 100;
    return auswahlAufgabe(
      {
        bude: 'kasse', form: f, stufe, text: 'Gib das Rückgeld!', sprechtext: `${wareR} kostet ${euro(preis)}. Der Kunde bezahlt mit ${schein / 100} Euro. Lege das Rückgeld hin.`,
        antwort: rueck, fehler, schritt: 10, format: (w) => euro(w), frei: true,
        kompetenz: 'groessen', dimension: 'anwendung',
        idee: 'Rückgeld findest du durch Ergänzen: erst bis zum vollen Euro, dann bis zum Schein.',
        schritte: [`${euro(preis)} + ${euro(ergaenzung - preis)} = ${euro(ergaenzung)}`, `${euro(ergaenzung)} + ${euro(schein - ergaenzung)} = ${euro(schein)}`, `Rückgeld: ${euro(ergaenzung - preis)} + ${euro(schein - ergaenzung)} = ${euro(rueck)}`],
        daten: { ware: wareR, preis, schein, modus: 'rueckgeld', anzeige: 'euro' },
      },
      rng,
    );
  }
  // Einkaufszettel mit Kommazahlen
  const waren = rng.shuffle([...WAREN]).slice(0, 3);
  const preise = waren.map(() => rng.int(1, 4) * 100 + rng.pick([5, 10, 25, 40, 50, 75, 90, 95]));
  const summe = preise.reduce((s, p) => s + p, 0);
  const fehler: Fehler[] = [
    // „1,05“ als 1,50 gelesen
    { wert: summe + preise.filter((p) => p % 100 < 10).reduce((s, p) => s + (p % 100) * 9, 0) || summe + 90, fehlerArt: 'stelle' },
    { wert: summe - 100, fehlerArt: 'uebertrag' },
    { wert: summe + 10, fehlerArt: 'uebertrag' },
  ];
  return auswahlAufgabe(
    {
      bude: 'kasse', form: 'einkauf', stufe, text: 'Bezahle den Einkauf!', sprechtext: `Du kaufst ${waren.map((w, i) => `${w} für ${euro(preise[i] ?? 0)}`).join(', ')}. Lege den ganzen Betrag passend hin.`,
      antwort: summe, fehler, schritt: 10, format: (w) => euro(w), frei: true,
      kompetenz: 'groessen', dimension: 'anwendung',
      idee: 'Erst die Euro zusammenzählen, dann die Cent. 100 Cent sind 1 Euro.',
      schritte: [`Euro: ${preise.map((p) => Math.floor(p / 100)).join(' + ')} = ${preise.reduce((s, p) => s + Math.floor(p / 100), 0)} €`, `Cent: ${preise.map((p) => p % 100).join(' + ')} = ${preise.reduce((s, p) => s + (p % 100), 0)} ct`, `Zusammen: ${euro(summe)}`],
      daten: { waren, preise, modus: 'einkauf', anzeige: 'euro' },
    },
    rng,
  );
}

/* ---------- Schätz-Bude ---------- */

interface Ding {
  /** Was auf dem Plakat steht. */
  ding: string;
  frage: string;
  /** Lösungssatz, {} steht für den Wert mit Einheit. */
  satz: string;
  wert: number;
  einheit: string;
  /** Andere Einheiten derselben Größe, die als falsche Antworten dienen. */
  falsch: string[];
  art: 'laenge' | 'gewicht' | 'volumen' | 'zeit';
}
const D = (ding: string, frage: string, satz: string, wert: number, einheit: string, falsch: string[], art: Ding['art']): Ding => ({ ding, frage, satz, wert, einheit, falsch, art });
const DINGE: Ding[] = [
  D('Ein Bleistift', 'Wie lang ist ein Bleistift?', 'Ein Bleistift ist ungefähr {} lang.', 15, 'cm', ['mm', 'm', 'km'], 'laenge'),
  D('Eine Zimmertür', 'Wie hoch ist eine Zimmertür?', 'Eine Zimmertür ist ungefähr {} hoch.', 2, 'm', ['cm', 'mm', 'km'], 'laenge'),
  D('Eine Ameise', 'Wie lang ist eine Ameise?', 'Eine Ameise ist ungefähr {} lang.', 5, 'mm', ['cm', 'm', 'km'], 'laenge'),
  D('Ein Bus', 'Wie lang ist ein Bus?', 'Ein Bus ist ungefähr {} lang.', 12, 'm', ['cm', 'mm', 'km'], 'laenge'),
  D('Ein Fußballfeld', 'Wie lang ist ein Fußballfeld?', 'Ein Fußballfeld ist ungefähr {} lang.', 100, 'm', ['cm', 'mm', 'km'], 'laenge'),
  D('Eine Wanderung', 'Wie weit geht man bei einer Tageswanderung?', 'Bei einer Tageswanderung geht man ungefähr {}.', 8, 'km', ['m', 'cm', 'mm'], 'laenge'),
  D('Ein Schulheft', 'Wie breit ist ein Schulheft?', 'Ein Schulheft ist ungefähr {} breit.', 21, 'cm', ['mm', 'm', 'km'], 'laenge'),
  D('Ein Daumen', 'Wie breit ist ein Daumen?', 'Ein Daumen ist ungefähr {} breit.', 2, 'cm', ['mm', 'm', 'km'], 'laenge'),
  D('Ein Marienkäfer', 'Wie lang ist ein Marienkäfer?', 'Ein Marienkäfer ist ungefähr {} lang.', 7, 'mm', ['cm', 'm', 'km'], 'laenge'),
  D('Ein Lineal', 'Wie lang ist ein Schullineal?', 'Ein Schullineal ist ungefähr {} lang.', 30, 'cm', ['mm', 'm', 'km'], 'laenge'),
  D('Ein Klassenraum', 'Wie lang ist ein Klassenraum?', 'Ein Klassenraum ist ungefähr {} lang.', 9, 'm', ['cm', 'mm', 'km'], 'laenge'),
  D('Ein Schulweg', 'Wie lang ist ein kurzer Schulweg zu Fuß?', 'Ein kurzer Schulweg ist ungefähr {} lang.', 1, 'km', ['m', 'cm', 'mm'], 'laenge'),
  D('Ein Riesenrad', 'Wie hoch ist ein großes Riesenrad?', 'Ein großes Riesenrad ist ungefähr {} hoch.', 50, 'm', ['cm', 'mm', 'km'], 'laenge'),
  D('Eine Autobahnfahrt', 'Wie weit fährt ein Auto auf der Autobahn in einer Stunde?', 'Auf der Autobahn fährt ein Auto in einer Stunde ungefähr {}.', 120, 'km', ['m', 'cm', 'mm'], 'laenge'),
  D('Eine Briefmarke', 'Wie breit ist eine Briefmarke?', 'Eine Briefmarke ist ungefähr {} breit.', 3, 'cm', ['mm', 'm', 'km'], 'laenge'),
  D('Ein Apfel', 'Wie schwer ist ein Apfel?', 'Ein Apfel wiegt ungefähr {}.', 150, 'g', ['kg', 't'], 'gewicht'),
  D('Ein Kind', 'Wie schwer ist ein Kind in Klasse 4?', 'Ein Kind in Klasse 4 wiegt ungefähr {}.', 30, 'kg', ['g', 't'], 'gewicht'),
  D('Eine Tafel Schokolade', 'Wie schwer ist eine Tafel Schokolade?', 'Eine Tafel Schokolade wiegt ungefähr {}.', 100, 'g', ['kg', 't'], 'gewicht'),
  D('Ein Elefant', 'Wie schwer ist ein Elefant?', 'Ein Elefant wiegt ungefähr {}.', 5, 't', ['kg', 'g'], 'gewicht'),
  D('Ein Sack Kartoffeln', 'Wie schwer ist ein Sack Kartoffeln?', 'Ein Sack Kartoffeln wiegt ungefähr {}.', 5, 'kg', ['g', 't'], 'gewicht'),
  D('Eine Banane', 'Wie schwer ist eine Banane?', 'Eine Banane wiegt ungefähr {}.', 120, 'g', ['kg', 't'], 'gewicht'),
  D('Ein Auto', 'Wie schwer ist ein Auto?', 'Ein Auto wiegt ungefähr {}.', 1, 't', ['kg', 'g'], 'gewicht'),
  D('Ein Schulranzen', 'Wie schwer ist ein gepackter Schulranzen?', 'Ein gepackter Schulranzen wiegt ungefähr {}.', 4, 'kg', ['g', 't'], 'gewicht'),
  D('Ein Blatt Papier', 'Wie schwer ist ein Blatt Papier?', 'Ein Blatt Papier wiegt ungefähr {}.', 5, 'g', ['kg', 't'], 'gewicht'),
  D('Ein Hund', 'Wie schwer ist ein mittelgroßer Hund?', 'Ein mittelgroßer Hund wiegt ungefähr {}.', 20, 'kg', ['g', 't'], 'gewicht'),
  D('Ein Ei', 'Wie schwer ist ein Hühnerei?', 'Ein Hühnerei wiegt ungefähr {}.', 60, 'g', ['kg', 't'], 'gewicht'),
  D('Ein Eimer Wasser', 'Wie viel passt in einen Putzeimer?', 'In einen Putzeimer passen ungefähr {}.', 10, 'l', ['ml'], 'volumen'),
  D('Eine Trinkflasche', 'Wie viel passt in eine Trinkflasche für die Schule?', 'In eine Trinkflasche passen ungefähr {}.', 500, 'ml', ['l'], 'volumen'),
  D('Ein Esslöffel', 'Wie viel passt in einen Esslöffel?', 'In einen Esslöffel passen ungefähr {}.', 15, 'ml', ['l'], 'volumen'),
  D('Ein Aquarium', 'Wie viel Wasser passt in ein kleines Aquarium?', 'In ein kleines Aquarium passen ungefähr {}.', 60, 'l', ['ml'], 'volumen'),
  D('Eine Tasse', 'Wie viel passt in eine Tasse?', 'In eine Tasse passen ungefähr {}.', 250, 'ml', ['l'], 'volumen'),
  D('Eine Milchtüte', 'Wie viel passt in eine Milchtüte?', 'In eine Milchtüte passt ungefähr {}.', 1, 'l', ['ml'], 'volumen'),
  D('Ein Teelöffel', 'Wie viel passt in einen Teelöffel?', 'In einen Teelöffel passen ungefähr {}.', 5, 'ml', ['l'], 'volumen'),
  D('Eine Badewanne', 'Wie viel passt in eine Badewanne?', 'In eine Badewanne passen ungefähr {}.', 150, 'l', ['ml'], 'volumen'),
  D('Ein Glas', 'Wie viel passt in ein Glas?', 'In ein Glas passen ungefähr {}.', 200, 'ml', ['l'], 'volumen'),
  D('Zähneputzen', 'Wie lange dauert Zähneputzen?', 'Zähneputzen dauert ungefähr {}.', 3, 'Minuten', ['Sekunden', 'Stunden', 'Tage'], 'zeit'),
  D('Eine Schulstunde', 'Wie lange dauert eine Schulstunde?', 'Eine Schulstunde dauert ungefähr {}.', 45, 'Minuten', ['Sekunden', 'Stunden', 'Tage'], 'zeit'),
  D('Eine Nacht Schlaf', 'Wie lange schläft ein Kind in der Nacht?', 'Ein Kind schläft nachts ungefähr {}.', 10, 'Stunden', ['Minuten', 'Sekunden', 'Tage'], 'zeit'),
  D('Ein 50-Meter-Lauf', 'Wie lange dauert ein 50-Meter-Lauf?', 'Ein 50-Meter-Lauf dauert ungefähr {}.', 10, 'Sekunden', ['Minuten', 'Stunden', 'Tage'], 'zeit'),
  D('Die Sommerferien', 'Wie lange dauern die Sommerferien?', 'Die Sommerferien dauern ungefähr {}.', 42, 'Tage', ['Stunden', 'Minuten', 'Sekunden'], 'zeit'),
  D('Ein Lied', 'Wie lange dauert ein Lied im Radio?', 'Ein Lied im Radio dauert ungefähr {}.', 3, 'Minuten', ['Sekunden', 'Stunden', 'Tage'], 'zeit'),
  D('Ein Fußballspiel', 'Wie lange dauert ein Fußballspiel ohne Pause?', 'Ein Fußballspiel dauert ohne Pause ungefähr {}.', 90, 'Minuten', ['Sekunden', 'Stunden', 'Tage'], 'zeit'),
  D('Bis 20 zählen', 'Wie lange dauert langsames Zählen bis 20?', 'Langsam bis 20 zählen dauert ungefähr {}.', 20, 'Sekunden', ['Minuten', 'Stunden', 'Tage'], 'zeit'),
  D('Ein Schultag', 'Wie lange dauert ein Schultag?', 'Ein Schultag dauert ungefähr {}.', 6, 'Stunden', ['Minuten', 'Sekunden', 'Tage'], 'zeit'),
  D('Die Herbstferien', 'Wie lange dauern die Herbstferien?', 'Die Herbstferien dauern ungefähr {}.', 14, 'Tage', ['Stunden', 'Minuten', 'Sekunden'], 'zeit'),
  D('Eine Fahrt im Karussell', 'Wie lange dauert eine Fahrt im Kinderkarussell?', 'Eine Fahrt im Kinderkarussell dauert ungefähr {}.', 3, 'Minuten', ['Sekunden', 'Stunden', 'Tage'], 'zeit'),
];

export function baueSchaetzen(stufe: Stufe, rng: Rng, form?: string): AuswahlAufgabe {
  const arten = stufe === 'bronze' ? ['laenge'] : stufe === 'silber' ? ['gewicht', 'volumen'] : ['zeit'];
  const f = pickForm(arten, form, rng);
  const ding = rng.pick(DINGE.filter((d) => d.art === f));
  const texte = [`${ding.wert} ${ding.einheit}`, ...ding.falsch.map((e) => `${ding.wert} ${e}`), `${zahlText(ding.wert * 10)} ${ding.einheit}`, `${zahlText(ding.wert * 100)} ${ding.einheit}`].slice(0, 4);
  const c = codeAuswahl(texte, 0, rng);
  return auswahlAufgabe(
    {
      bude: 'schaetzbude', form: f, stufe, text: `${ding.frage.replace('?', '')} ungefähr?`, sprechtext: `${ding.frage.replace('?', '')} ungefähr?`,
      ...c, kompetenz: 'groessen', dimension: 'wissen',
      idee: 'Vergleiche mit etwas, das du kennst: 1 cm ist etwa ein Fingernagel breit, 1 m ein großer Schritt, 1 kg eine Packung Mehl, 1 l eine Milchtüte.',
      schritte: [ding.satz.replace('{}', `${ding.wert} ${ding.einheit}`)],
      daten: { ding: ding.ding, art: ding.art },
    },
    rng,
  );
}

/* ---------- Uhr-Karussell ---------- */

export const uhrText = (min: number): string => `${Math.floor(min / 60) % 24}:${String(min % 60).padStart(2, '0')} Uhr`;

/**
 * Stunde (0 bis 11) aus dem Winkel, an den das Kind den kurzen Zeiger zieht. Der Zeiger wandert mit den Minuten
 * weiter (bei „halb 8“ steht er zwischen 7 und 8), deshalb zählt der Minutenanteil mit – sonst spränge er beim
 * Loslassen eine Stunde vor. Steht der lange Zeiger noch auf 12, gehört „genau zwischen 7 und 8“ zu 7.
 */
export function stundeAusWinkel(grad: number, minute: number): number {
  const stunden = (grad - minute * 0.5) / 30;
  const h = Math.floor(stunden + (minute === 0 ? 0.3 : 0.5));
  return ((h % 12) + 12) % 12;
}

/**
 * Welchen Zeiger greift das Kind? Außen immer den langen. Nahe der Mitte den, der näher am Finger liegt; liegen
 * beide (fast) übereinander, den kurzen – am Anfang stehen beide auf 12, und außen ist der lange noch zu fassen.
 */
export function gegriffenerZeiger(grad: number, zeit: number, naheMitte: boolean): 'minute' | 'stunde' {
  if (!naheMitte) return 'minute';
  const abstand = (ziel: number): number => Math.abs(((grad - ziel + 540) % 360) - 180);
  const kurz = abstand((zeit * 0.5) % 360);
  return kurz <= 15 || kurz < abstand((zeit % 60) * 6) ? 'stunde' : 'minute';
}

/** Wo der kurze Zeiger steht, in Worten: bei „halb“ genau zwischen zwei Stunden. */
export function kurzerZeigerText(stunde: number, minute: number): string {
  const naechste = (stunde % 12) + 1;
  if (minute === 0) return `zeigt genau auf ${stunde}`;
  if (minute === 30) return `steht genau zwischen ${stunde} und ${naechste}`;
  return minute < 30 ? `steht ein Stück hinter der ${stunde}` : `steht zwischen ${stunde} und ${naechste}, näher an der ${naechste}`;
}

export function baueUhr(stufe: Stufe, rng: Rng, form?: string): AuswahlAufgabe {
  const f = pickForm(stufe === 'bronze' ? ['viertel'] : stufe === 'silber' ? ['minuten'] : ['spanne'], form, rng);
  const stunde = rng.int(1, 11);
  if (f === 'spanne') {
    const ab = (stunde + 12) * 60 + rng.int(1, 11) * 5;
    const dauer = rng.pick([25, 35, 40, 45, 50, 55, 70, 85]);
    const an = ab + dauer;
    const fehler: Fehler[] = [
      { wert: an - 60, fehlerArt: 'uebertrag' },
      { wert: an + 60, fehlerArt: 'uebertrag' },
      { wert: an - 10, fehlerArt: 'sonstige' },
      { wert: ab + dauer + 40, fehlerArt: 'stelle' },
    ];
    const bisVoll = 60 - (ab % 60);
    return auswahlAufgabe(
      {
        bude: 'uhrkarussell', form: f, stufe, text: 'Wann kommt das Bähnchen an?', sprechtext: `Das Bähnchen fährt um ${uhrText(ab)} los. Die Fahrt dauert ${dauer} Minuten. Stelle die Uhr auf die Ankunftszeit.`,
        antwort: an, fehler, schritt: 5, format: (w) => uhrText(w), frei: true,
        kompetenz: 'groessen', dimension: 'anwendung',
        idee: 'Rechne erst bis zur vollen Stunde, dann den Rest.',
        schritte: [`${uhrText(ab)} + ${Math.min(bisVoll, dauer)} min = ${uhrText(ab + Math.min(bisVoll, dauer))}`, ...(dauer > bisVoll ? [`+ ${dauer - bisVoll} min = ${uhrText(an)}`] : [])],
        daten: { min: an, start: ab, dauer, raster: 5, anzeige: 'uhr' },
      },
      rng,
    );
  }
  const minute = f === 'viertel' ? rng.pick([0, 15, 30, 45]) : rng.int(1, 11) * 5 + (rng.next() < 0.3 ? rng.int(1, 4) : 0);
  const zeit = stunde * 60 + minute;
  const fehler: Fehler[] = [
    // Stundenzeiger falsch gelesen (eine Stunde zu viel, typisch bei „halb“)
    { wert: zeit + 60, fehlerArt: 'sonstige' },
    { wert: zeit - 60 > 0 ? zeit - 60 : zeit + 120, fehlerArt: 'sonstige' },
    // Zeiger vertauscht: Minutenzeiger als Stunde
    { wert: (Math.round(minute / 5) % 12 || 12) * 60 + (stunde % 12) * 5, fehlerArt: 'ziffern' },
  ];
  const lesen = minute === 30 ? `halb ${(stunde % 12) + 1}` : minute === 15 ? `Viertel nach ${stunde}` : minute === 45 ? `Viertel vor ${(stunde % 12) + 1}` : minute === 0 ? `${stunde} Uhr` : '';
  return auswahlAufgabe(
    {
      bude: 'uhrkarussell', form: f, stufe, text: `Stelle die Uhr auf ${lesen || uhrText(zeit)}!`, sprechtext: `Stelle die Uhr auf ${lesen || uhrText(zeit)}.`,
      antwort: zeit, fehler, schritt: 5, frei: true,
      format: (w) => uhrText(w),
      kompetenz: 'groessen', dimension: f === 'viertel' ? 'wissen' : 'sicherheit',
      idee: 'Der kurze Zeiger zeigt die Stunde, der lange die Minuten. Jede Zahl auf dem Ziffernblatt sind 5 Minuten für den langen Zeiger.',
      schritte: [`Der kurze Zeiger ${kurzerZeigerText(stunde, minute)}.`, `Der lange Zeiger zeigt ${minute} Minuten.`, `Also ${uhrText(zeit)}${lesen ? ` (${lesen})` : ''}.`],
      daten: { min: zeit, raster: minute % 5 ? 1 : 5, anzeige: 'uhr' },
    },
    rng,
  );
}

/* ---------- Umrechnungs-Memory ---------- */

interface Paar {
  links: string;
  rechts: string;
  falsch: string[];
}
function paare(stufe: Stufe, rng: Rng): Paar {
  if (stufe === 'bronze') {
    const m = rng.int(1, 9);
    const cm = rng.int(1, 9) * 10 + rng.int(1, 9);
    if (rng.next() < 0.5) return { links: `${m} m ${cm} cm`, rechts: `${m * 100 + cm} cm`, falsch: [`${zahlText(m * 1000 + cm)} cm`, `${m * 10 + cm} cm`, `${m + cm} cm`] };
    const e = rng.int(1, 9);
    const ct = rng.int(1, 9) * 10 + rng.pick([0, 5]);
    return { links: `${e} € ${ct} ct`, rechts: `${e * 100 + ct} ct`, falsch: [`${e * 10 + ct} ct`, `${zahlText(e * 1000 + ct)} ct`, `${e + ct} ct`] };
  }
  if (stufe === 'silber') {
    const k = rng.int(1, 9);
    const g = rng.int(1, 9) * 100 + rng.pick([0, 50]);
    if (rng.next() < 0.5) return { links: `${k} kg ${g} g`, rechts: `${zahlText(k * 1000 + g)} g`, falsch: [`${zahlText(k * 100 + g)} g`, `${zahlText(k * 10000 + g)} g`, `${zahlText(k * 1000 + g)} kg`] };
    return { links: `${k} l ${g} ml`, rechts: `${zahlText(k * 1000 + g)} ml`, falsch: [`${zahlText(k * 100 + g)} ml`, `${zahlText(k * 10000 + g)} ml`, `${zahlText(k * 1000 + g)} l`] };
  }
  const v = rng.pick([
    () => { const a = rng.int(1, 9); return { links: `${a},5 km`, rechts: `${zahlText(a * 1000 + 500)} m`, falsch: [`${a * 100 + 5} m`, `${zahlText(a * 1000 + 5)} m`, `${a * 10 + 5} m`] }; },
    () => { const a = rng.int(1, 9); const b = rng.int(10, 95); return { links: `${a},${String(b).padStart(2, '0')} €`, rechts: `${a * 100 + b} ct`, falsch: [`${a * 10 + b} ct`, `${zahlText(a * 1000 + b)} ct`, `${a + b} ct`] }; },
    () => { const a = rng.int(1, 4); return { links: `${a} h ${15} min`, rechts: `${a * 60 + 15} min`, falsch: [`${a * 100 + 15} min`, `${a + 15} min`, `${a * 10 + 15} min`] }; },
    () => { const a = rng.int(1, 9); return { links: `${a},25 kg`, rechts: `${zahlText(a * 1000 + 250)} g`, falsch: [`${a * 100 + 25} g`, `${zahlText(a * 1000 + 25)} g`, `${a * 10 + 25} g`] }; },
  ]);
  return v();
}

export function baueMemory(stufe: Stufe, rng: Rng, form?: string): AuswahlAufgabe {
  void form;
  let p = paare(stufe, rng);
  for (let i = 0; i < 20 && new Set([p.rechts, ...p.falsch]).size < 4; i++) p = paare(stufe, rng);
  const texte = [...new Set([p.rechts, ...p.falsch])].slice(0, 4);
  const c = codeAuswahl(texte, 0, rng);
  return auswahlAufgabe(
    {
      bude: 'umrechnungsmemory', form: stufe, stufe, text: `${p.links} = ?`, sprechtext: `Welche Karte passt zu ${p.links}?`,
      ...c, kompetenz: 'groessen', dimension: 'sicherheit',
      idee: 'Merke dir: 1 m = 100 cm, 1 € = 100 ct, 1 kg = 1 000 g, 1 l = 1 000 ml, 1 km = 1 000 m, 1 h = 60 min.',
      schritte: [`${p.links} = ${p.rechts}`],
      daten: { links: p.links },
    },
    rng,
  );
}

/* ---------- Achterbahn-Architekt ---------- */

export function baueAchterbahn(stufe: Stufe, rng: Rng, form?: string): AuswahlAufgabe {
  const f = pickForm(stufe === 'bronze' ? ['meter'] : stufe === 'silber' ? ['einheiten'] : ['umfang'], form, rng);
  if (f === 'umfang') {
    const x = rng.int(3, 12) * 5;
    const y = rng.int(2, 8) * 5;
    // Länge ist die längere Seite
    const a = Math.max(x, y);
    const b = Math.min(x, y);
    const u = 2 * (a + b);
    const figur = a === b ? `ein Quadrat mit ${a} Meter Seitenlänge` : `ein Rechteck, ${a} Meter lang und ${b} Meter breit`;
    const fehler: Fehler[] = [
      { wert: a + b, fehlerArt: 'sonstige' },
      { wert: a * b, fehlerArt: 'operation' },
      { wert: 2 * a + b, fehlerArt: 'sonstige' },
    ];
    return auswahlAufgabe(
      {
        bude: 'achterbahn', form: f, stufe, text: 'Schienen für die ganze Runde!', sprechtext: `Die Bahn fährt außen um ${figur}. Lege genau so viele Meter Schienen, wie die ganze Runde lang ist.`,
        antwort: u, fehler, schritt: 10, format: (w) => `${zahlText(w)} m`, frei: true,
        kompetenz: 'groessen', dimension: 'anwendung',
        idee: 'Die Runde geht an allen vier Seiten entlang. Gegenüberliegende Seiten sind gleich lang.',
        schritte: [`${a} m + ${b} m + ${a} m + ${b} m = ${u} m`],
        daten: { teile: [a, b, a, b], rechteck: true, ziel: u, gebaut: 0, stuecke: [100, 50, 10, 5], anzeige: 'einheit', einheit: 'm' },
      },
      rng,
    );
  }
  if (f === 'einheiten') {
    const km = rng.next() < 0.5;
    const ziel = km ? 1000 : 300;
    const gebaut = km ? rng.int(2, 8) * 100 + rng.int(1, 9) * 10 : rng.int(1, 2) * 100 + rng.int(1, 9) * 10;
    const fehlt = ziel - gebaut;
    const fehler: Fehler[] = [
      { wert: fehlt + 100, fehlerArt: 'uebertrag' },
      { wert: (km ? 1000 : 100) - (gebaut % 100), fehlerArt: 'sonstige' },
      { wert: fehlt - 10, fehlerArt: 'uebertrag' },
    ];
    const zeige = (w: number) => (km ? `${zahlText(w)} m` : `${Math.floor(w / 100)} m ${w % 100} cm`.replace(/^0 m /, ''));
    return auswahlAufgabe(
      {
        bude: 'achterbahn', form: f, stufe, text: 'Lege das fehlende Stück!',
        sprechtext: km ? `Die Bahn soll einen Kilometer lang werden. ${gebaut} Meter sind gebaut. Lege die fehlenden Schienen.` : `Das Modell soll 3 Meter lang werden. ${zeige(gebaut)} sind gebaut. Lege die fehlenden Schienen.`,
        antwort: fehlt, fehler: fehler.filter((x) => x.wert > 0), schritt: 10, format: (w) => zeige(w), frei: true,
        kompetenz: 'groessen', dimension: 'anwendung',
        idee: km ? '1 km sind 1 000 m. Ergänze bis 1 000.' : '1 m sind 100 cm, 3 m also 300 cm. Ergänze bis 300 cm.',
        schritte: [`${gebaut} + ${fehlt} = ${zahlText(ziel)}`, `Es fehlen ${zeige(fehlt)}.`],
        daten: km ? { teile: [gebaut, fehlt], ziel, gebaut, stuecke: [100, 50, 10], anzeige: 'einheit', einheit: 'm' } : { teile: [gebaut, fehlt], ziel, gebaut, stuecke: [100, 50, 10, 5, 1], anzeige: 'mcm' },
      },
      rng,
    );
  }
  const ziel = rng.pick([100, 150, 200]);
  const a = rng.int(2, 6) * 10 + rng.int(1, 9);
  const b = rng.int(1, 4) * 10 + rng.int(1, 9);
  const fehlt = ziel - a - b;
  if (fehlt <= 0) return baueAchterbahn(stufe, rng, 'meter');
  const fehler: Fehler[] = [
    { wert: fehlt + 10, fehlerArt: 'uebertrag' },
    { wert: fehlt - 10 > 0 ? fehlt - 10 : fehlt + 20, fehlerArt: 'uebertrag' },
    { wert: ziel - a, fehlerArt: 'sonstige' },
  ];
  return auswahlAufgabe(
    {
      bude: 'achterbahn', form: 'meter', stufe, text: 'Lege das fehlende Stück!', sprechtext: `Die Bahn soll ${ziel} Meter lang werden. Gebaut sind ${a} Meter und ${b} Meter. Lege die fehlenden Schienen.`,
      antwort: fehlt, fehler, schritt: 5, format: (w) => `${w} m`, frei: true,
      kompetenz: 'groessen', dimension: 'anwendung',
      idee: 'Erst zusammenzählen, was schon gebaut ist, dann bis zum Ziel ergänzen.',
      schritte: [`${a} m + ${b} m = ${a + b} m`, `${a + b} m + ${fehlt} m = ${ziel} m`],
      daten: { teile: [a, b, fehlt], ziel, gebaut: a + b, stuecke: [50, 20, 10, 5, 1], anzeige: 'einheit', einheit: 'm' },
    },
    rng,
  );
}
