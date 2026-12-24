/** Befunde der Prüfung vom 23.12.2026 (Änderungsliste 121–127 und 137–151), soweit ohne Bildschirm prüfbar. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUDEN_DEFINITIONEN } from '../src/buden';
import { wertText } from '../src/domain/aufgaben/anzeige';
import { baueGluecksrad, baueWuerfel, einsehbar, RAD_FARBEN } from '../src/domain/aufgaben/erkunden';
import { baueUhr, kurzerZeigerText } from '../src/domain/aufgaben/groessen';
import { divisionsSatz, divisionsSchritte } from '../src/domain/aufgaben/klasse5';
import { baueMurmeln, MURMELFARBEN } from '../src/domain/aufgaben/muster';
import { baueBand, baueFormen } from '../src/domain/aufgaben/raum';
import type { Aufgabe, AuswahlAufgabe } from '../src/domain/aufgaben/typen';
import { elternSaetze, type Ereignis } from '../src/domain/lernprofil/lernprofil';
import { createRng } from '../src/domain/rng';
import { sprechbar } from '../src/services/sprache';

/** Zeitgrenze für rechenintensive Tests: Der GitHub-Rechner ist deutlich langsamer als ein eigener. */
const LANGSAM = 60_000;
const viele = <T>(n: number, f: (rng: ReturnType<typeof createRng>) => T): T[] => Array.from({ length: n }, (_, i) => f(createRng(i * 31 + 7)));
const loesung = (a: AuswahlAufgabe): string => a.labels?.[a.antwort] ?? '';
const auswahl = (a: AuswahlAufgabe): string[] => a.optionen.map((o) => a.labels?.[o.wert] ?? '');

describe('121 Die Farbe verrät nichts', () => {
  const zaehle = (paare: [string, string][]) => {
    for (const art of ['sicher', 'möglich', 'unmöglich']) {
      const teil = paare.filter(([x]) => x === art);
      for (const f of MURMELFARBEN) expect(teil.filter(([, y]) => y === f).length / teil.length, `${art} ${f}`).toBeGreaterThan(0.18);
    }
  };
  it('Murmel-Labor', () => {
    zaehle(
      viele(4000, (rng) => baueMurmeln('bronze', rng)).map((a) => {
        const farbe = MURMELFARBEN.findIndex((f) => a.text.includes(` ${f}e `) || a.text.startsWith(`Eine ${f}e `));
        const n = a.daten.anzahl as number[];
        const summe = n.reduce((s, x) => s + x, 0);
        expect(loesung(a)).toBe(n[farbe] === summe ? 'sicher' : n[farbe] ? 'möglich' : 'unmöglich');
        expect(a.erklaerung?.schritte[0]).not.toMatch(/0 /);
        return [loesung(a), MURMELFARBEN[farbe] ?? ''];
      }),
    );
  }, LANGSAM);
  it('Glücksrad, und ein einfarbiges Rad heißt nicht immer „sicher“', () => {
    const alle = viele(4000, (rng) => baueGluecksrad('bronze', rng, 'moeglich'));
    zaehle(
      alle.map((a) => {
        const farbe = RAD_FARBEN.findIndex((f) => a.text.includes(` ${f} `));
        const felder = a.daten.felder as number[];
        const n = felder.filter((x) => x === farbe).length;
        expect(loesung(a)).toBe(n === felder.length ? 'sicher' : n ? 'möglich' : 'unmöglich');
        return [loesung(a), RAD_FARBEN[farbe] ?? ''];
      }),
    );
    const einfarbig = alle.filter((a) => new Set(a.daten.felder as number[]).size === 1);
    expect(einfarbig.filter((a) => loesung(a) === 'unmöglich').length / einfarbig.length).toBeGreaterThan(0.2);
  }, LANGSAM);
  it('Glücksrad Silber: keine knappen Strichlisten, das richtige Rad ist mindestens dreimal so wahrscheinlich', () => {
    for (const a of viele(2000, (rng) => baueGluecksrad('silber', rng))) {
      const [rot = 0] = a.daten.striche as number[];
      const wahr = [6, 4, 2].map((r) => (r / 8) ** rot * (1 - r / 8) ** (20 - rot));
      const richtig = ['Rad A', 'Rad B', 'Rad C'].indexOf(loesung(a));
      wahr.forEach((w, i) => i !== richtig && expect((wahr[richtig] ?? 0) / w, `${rot}-mal rot`).toBeGreaterThan(3));
    }
  }, LANGSAM);
});

describe('122–125 Zelt-Dekorateur und Formen-Sortierer', () => {
  // Rechter Winkel in einer Ecke des Kästchens: [rechts?, unten?]
  const ECKE: Record<string, [number, number]> = { '◢': [1, 1], '◣': [0, 1], '◤': [0, 0], '◥': [1, 0] };
  const zeichen = ([x, y]: [number, number]) => Object.keys(ECKE).find((k) => ECKE[k]?.[0] === x && ECKE[k]?.[1] === y);
  const passt = (folge: string[], f: (e: [number, number]) => [number, number]) => folge.every((z, i) => i === 0 || zeichen(f(ECKE[folge[i - 1] ?? ''] ?? [0, 0])) === z);
  it('122 „Wie entsteht das nächste Bild?“ hat genau eine richtige Antwort', () => {
    const arten = new Set<string>();
    for (const a of viele(4000, (rng) => baueBand('gold', rng)).filter((x) => x.form === 'abbildung')) {
      const folge = a.daten.folge as string[];
      arten.add(loesung(a));
      if (!folge.every((z) => z in ECKE)) {
        // ▲ ▶ ▼ ◀: vier verschiedene Richtungen, das geht nur mit Drehen
        expect(new Set(folge).size).toBe(4);
        expect(loesung(a)).toBe('gedreht');
        continue;
      }
      const wahr = {
        verschoben: passt(folge, (e) => e),
        gespiegelt: passt(folge, ([x, y]) => [1 - x, y]) || passt(folge, ([x, y]) => [x, 1 - y]) || passt(folge, ([x, y]) => [y, x]) || passt(folge, ([x, y]) => [1 - y, 1 - x]),
        gedreht: passt(folge, ([x, y]) => [1 - y, x]) || passt(folge, ([x, y]) => [y, 1 - x]) || passt(folge, ([x, y]) => [1 - x, 1 - y]),
      };
      // Schräge Spiegelachsen lassen ◢ gleich aussehen; gemeint ist in der App Umklappen nach der Seite oder nach oben
      if (loesung(a) === 'verschoben') wahr.gespiegelt = passt(folge, ([x, y]) => [1 - x, y]) || passt(folge, ([x, y]) => [x, 1 - y]);
      expect(Object.entries(wahr).filter(([, w]) => w).map(([k]) => k), folge.join('')).toEqual([loesung(a)]);
    }
    expect(arten.size).toBe(3);
  }, LANGSAM);
  it('123 Quadrat und Rechteck, Würfel und Quader stehen nie zusammen zur Wahl; Kegel ohne Eckenfrage', () => {
    const namen = new Set<string>();
    for (const s of ['bronze', 'silber'] as const)
      for (const a of viele(4000, (rng) => baueFormen(s, rng))) {
        const w = auswahl(a);
        expect(w.includes('Quadrat') && w.includes('Rechteck')).toBe(false);
        expect(w.includes('Würfel') && w.includes('Quader')).toBe(false);
        expect(new Set(w).size).toBe(4);
        if (a.text.includes('Ecken')) expect((a.daten as { name: string }).name).not.toBe('Kegel');
        else namen.add(loesung(a));
      }
    expect(namen.size).toBe(12);
  }, LANGSAM);
  it('124 „Welches Bild ist falsch?“ ist eindeutig', () => {
    const stellen = new Set<number>();
    for (const a of viele(3000, (rng) => baueBand('silber', rng))) {
      const folge = a.daten.folge as string[];
      const [x, y] = [...new Set(folge)];
      // Unabhängig nachgerechnet: alle Bausteine aus 1 bis 3 Bildern durchprobieren, die an genau einer Stelle nicht passen
      const falsch = new Set<number>();
      for (let n = 1; n <= 3; n++)
        for (let b = 0; b < 2 ** n; b++) {
          const abw = folge.map((_, i) => i).filter((i) => folge[i] !== ((b >> (i % n)) & 1 ? x : y));
          if (abw.length === 1) falsch.add((abw[0] ?? 0) + 1);
        }
      expect([...falsch], folge.join('')).toEqual([a.antwort]);
      stellen.add(a.antwort);
      // Nur Nummern, die es gibt
      expect(a.optionen).toHaveLength(4);
      for (const o of a.optionen) expect(o.wert >= 1 && o.wert <= 8, String(o.wert)).toBe(true);
    }
    expect(stellen.size).toBeGreaterThanOrEqual(5);
  }, LANGSAM);
});

describe('126 Würfelbauer: Im Schrägbild ist jede Stelle zu beurteilen', () => {
  // Bild nachrechnen wie in BildWuerfel.svelte: Welche Fläche sieht man an jedem Punkt?
  const S = 30;
  const T = 18;
  const sicht = (vorne: number[], hinten: number[]): string[] => {
    const punkte: string[] = [];
    for (let py = 1.5; py < 3 * S + 2 * T; py += 3)
      for (let px = 1.5; px < vorne.length * S + 2 * T; px += 3) {
        let oben = '';
        for (const [ty, reihe] of [[1, hinten], [0, vorne]] as [number, number[]][])
          reihe.forEach((h, tx) => {
            for (let z = 0; z < h; z++) {
              const u = px - tx * S - ty * T;
              const v = py - z * S - ty * T;
              const k = `${tx},${ty},${z}`;
              if (u >= 0 && u < S && v >= 0 && v < S) oben = `v${k}`;
              else if (v >= S && v < S + T && u - (v - S) >= 0 && u - (v - S) < S) oben = `o${k}`;
              else if (u >= S && u < S + T && v - (u - S) >= 0 && v - (u - S) < S) oben = `r${k}`;
            }
          });
        punkte.push(oben);
      }
    return punkte;
  };
  const alle = (breite: number, von: number): number[][] => (breite === 0 ? [[]] : alle(breite - 1, von).flatMap((r) => Array.from({ length: 4 - von }, (_, i) => [...r, i + von])));
  it('kein anderes Gebäude sieht (fast) genauso aus', () => {
    let gut = 0;
    for (const breite of [2, 3])
      for (const vorne of alle(breite, 1)) {
        const hinten = alle(breite, 0);
        const bilder = hinten.map((h) => sicht(vorne, h));
        hinten.forEach((h, i) => {
          if (!einsehbar([vorne, h])) return;
          gut++;
          // Mindestens ein gut sichtbares Stück Fläche Unterschied (Punkte im 3er-Raster, ein Quadrat hat 100)
          for (let j = 0; j < hinten.length; j++)
            if (j !== i) expect((bilder[i] ?? []).filter((p, k) => p !== bilder[j]?.[k]).length, `${vorne} / ${h} gegen ${hinten[j]}`).toBeGreaterThan(20);
        });
      }
    expect(gut).toBeGreaterThan(90);
  }, LANGSAM);
  it('die Aufgaben halten sich daran und bleiben abwechslungsreich', () => {
    const verschieden = new Set<string>();
    for (const a of viele(3000, (rng) => baueWuerfel('silber', rng, 'bau'))) {
      expect(einsehbar(a.daten.hoehen as number[][])).toBe(true);
      verschieden.add(JSON.stringify(a.daten.hoehen));
    }
    expect(verschieden.size).toBeGreaterThan(80);
  }, LANGSAM);
});

describe('127 Elternbericht', () => {
  const satz = (anteil: number) => {
    const e: Ereignis[] = Array.from({ length: 40 }, (_, i) => ({ t: 1_790_000_000_000 + (i % 4) * 86_400_000 + i, bude: 'dartbude', kompetenz: 'kopfrechnen', dimension: 'sicherheit', richtig: i < 40 * anteil, ms: 3000, gewertet: true }));
    return elternSaetze(e, 'kopfrechnen', 'Mia').join(' ');
  };
  it('lobt das Einmaleins erst ab 70 % richtig', () => {
    for (const x of [0, 0.3, 0.6]) {
      expect(satz(x)).toContain('Das Einmaleins braucht noch Übung.');
      expect(satz(x)).not.toContain('verstanden');
    }
    expect(satz(0.75)).toContain('Das Einmaleins ist grundsätzlich verstanden.');
    expect(satz(1)).toContain('Mia beherrscht das Einmaleins sicher.');
  });
});

describe('137–140 Texte in allen Buden', () => {
  const texte = (a: Aufgabe): string[] => [a.text, ...(a.erklaerung ? [a.erklaerung.idee, ...a.erklaerung.schritte] : []), ...(a.art === 'tresor' ? a.hinweise : []), ...a.optionen.map((o) => wertText(a, o.wert))];
  it('Einzahl stimmt, vierstellige Zahlen haben immer eine Lücke', () => {
    const MEHRZAHL = /(?<![\d,.·+−:=/ ] ?)\b1 (übrigen |volle )?(Kinder|Gondeln|Striche|Hinweise|Stücke|Aufgaben|Murmeln|Ganze|Kindern)\b/;
    // Beim schriftlichen Rechnen stehen Zahlen ohne Lücke (Ziffer unter Ziffer), auch in der Rechnung dazu
    // Erst sammeln, dann einmal vergleichen: ein `expect` je Text wäre auf dem GitHub-Rechner zu langsam
    const funde: string[] = [];
    let geprueft = 0;
    for (const [id, def] of Object.entries(BUDEN_DEFINITIONEN))
      for (const stufe of ['bronze', 'silber', 'gold'] as const)
        for (const a of viele(400, (rng) => def!.erzeuge(stufe, rng, () => 1)))
          for (const t of texte(a)) {
            geprueft++;
            if (MEHRZAHL.test(t) || (id !== 'geisterbahn' && /(?<![\d,])\d{4,}/.test(t)) || /undefined|NaN/.test(t)) funde.push(`${id} ${stufe}: ${t}`);
          }
    expect(geprueft).toBeGreaterThan(100_000);
    expect(funde.slice(0, 10)).toEqual([]);
  }, LANGSAM);
  it('138 Uhr-Hilfe sagt, wo der kurze Zeiger steht', () => {
    expect(kurzerZeigerText(3, 0)).toBe('zeigt genau auf 3');
    expect(kurzerZeigerText(3, 30)).toBe('steht genau zwischen 3 und 4');
    expect(kurzerZeigerText(11, 45)).toBe('steht zwischen 11 und 12, näher an der 12');
    for (const a of viele(300, (rng) => baueUhr('bronze', rng))) expect(a.erklaerung?.schritte[0]).not.toContain('schon fast');
  });
  it('139 Division mit Rest ohne falsches Gleichheitszeichen', () => {
    expect(divisionsSchritte(45, 8).map((x) => divisionsSatz(x, 8))).toEqual(['45 : 8 = 5 Rest 5, denn 5 · 8 = 40']);
    expect(divisionsSchritte(824, 8).map((x) => divisionsSatz(x, 8))).toEqual(['8 : 8 = 1, denn 1 · 8 = 8', '8 passt nicht in 2, also 0, Rest 2', '24 : 8 = 3, denn 3 · 8 = 24']);
    for (let a = 100; a < 1000; a += 7)
      for (let d = 2; d <= 9; d++)
        for (const s of divisionsSchritte(a, d).map((x) => divisionsSatz(x, d))) {
          const m = s.match(/^(\d+) : (\d+) = (\d+)(?: Rest (\d+))?, denn (\d+) · (\d+) = (\d+)$/);
          if (!m) continue;
          const [t = 0, , q = 0, r = 0, , , p = 0] = m.slice(1).map((x) => Number(x ?? 0));
          expect(q * d + r).toBe(t);
          expect(q * d).toBe(p);
        }
  });
  it('140 Vorlesen macht aus „1 000“ keine zwei Zahlen', () => {
    expect(sprechbar('1 kg = 1\u202f000 g, 1\u202f234\u202f567')).toBe('1 kg = 1000 g, 1234567');
    expect(sprechbar('3, 100 und 7 200')).toBe('3, 100 und 7 200');
  });
});

describe('145/154 Kontrast', () => {
  const css = readFileSync(new URL('../src/app/stil.css', import.meta.url), 'utf8');
  const farbe = (name: string): string => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))?.[1] ?? '';
  const hell = (h: string): number => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  it('weiße Schrift auf roten und grünen Knöpfen hat mindestens 4,5 : 1', () => {
    for (const n of ['markise', 'wiese-dunkel']) expect(1.05 / (hell(farbe(n)) + 0.05), n).toBeGreaterThanOrEqual(4.5);
    expect(css).toMatch(/\.ticket\.gruen \{[^}]*--farbe: var\(--wiese-dunkel\)/);
  });
});
