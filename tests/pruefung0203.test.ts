/** Befunde der Prüfung vom 23.12.2026 (Änderungsliste 116–120): Hier darf nichts davon zurückkommen. */
import { describe, expect, it } from 'vitest';
import { detektivAufgabe, kannStimmen, kontrollUeberschlag } from '../src/domain/aufgaben/detektiv';
import { baueUhr, stundeAusWinkel, uhrText } from '../src/domain/aufgaben/groessen';
import { subtraktionsSchritte } from '../src/domain/aufgaben/schriftlich';
import { STUFEN } from '../src/domain/buden';
import { KNOBEL_ARTEN } from '../src/domain/knobel';
import { createRng } from '../src/domain/rng';
import { sprechbar } from '../src/services/sprache';

describe('116 Fehlerdetektiv: Überschlag', () => {
  it('nennt eine richtige Rechnung nie falsch', () => {
    // Alle Zahlen, die in den Aufgaben vorkommen können
    for (let a = 112; a <= 980; a++) for (let b = 126; b <= 699; b += 1) {
      if (!kannStimmen('+', a, b, a + b)) throw new Error(`${a} + ${b}`);
      if (a > b && !kannStimmen('−', a, b, a - b)) throw new Error(`${a} − ${b}`);
    }
    for (let a = 112; a <= 489; a++) for (let b = 12; b <= 39; b++) if (!kannStimmen('·', a, b, a * b)) throw new Error(`${a} · ${b}`);
    expect(kontrollUeberschlag('−', 523, 457).ergebnis).toBe(60);
    expect(kannStimmen('−', 523, 457, 66)).toBe(true);
  });
  it('erkennt grobe Fehler, die Aufgaben selbst bleiben unverändert prüfbar', () => {
    expect(kannStimmen('+', 456, 287, 643)).toBe(false);
    expect(kannStimmen('−', 825, 248, 677)).toBe(false);
    const rng = createRng(5);
    for (const stufe of STUFEN)
      for (let i = 0; i < 500; i++) {
        const a = detektivAufgabe(stufe, rng);
        const [x = 0, y = 0] = a.zahlen;
        // „Da stimmt etwas nicht!“ steht nur bei Rechnungen, die wirklich falsch sind
        if (!kannStimmen(a.op, x, y, a.gezeigt)) expect(a.fehler).not.toBe('keiner');
      }
  });
});

describe('117 Uhr-Karussell: kurzer Zeiger', () => {
  it('bleibt an der richtigen Stelle in seiner Stunde, zu jeder Minute', () => {
    for (let h = 0; h < 12; h++)
      for (let m = 0; m < 60; m++) {
        const richtig = (h * 60 + m) * 0.5;
        // auch wenn der Finger ein Stück daneben liegt
        for (const daneben of [-8, -4, 0, 4, 8]) expect(stundeAusWinkel((richtig + daneben + 360) % 360, m), `${h}:${m} ${daneben}`).toBe(h);
      }
  });
  it('langer Zeiger noch auf 12: genau zwischen 7 und 8 ist 7', () => {
    expect(stundeAusWinkel(225, 0)).toBe(7);
    expect(stundeAusWinkel(238, 0)).toBe(8);
    expect(stundeAusWinkel(359, 0)).toBe(0);
  });
});

describe('118 Vorlesen: Uhrzeiten', () => {
  it('spricht Uhrzeiten als Uhrzeit und Geteiltaufgaben als Geteiltaufgabe', () => {
    expect(sprechbar('Stelle die Uhr auf 7:35 Uhr.')).toBe('Stelle die Uhr auf 7 Uhr 35.');
    expect(sprechbar('Es ist 18:00 Uhr.')).toBe('Es ist 18 Uhr.');
    expect(sprechbar('Es ist 8:05 Uhr.')).toBe('Es ist 8 Uhr 5.');
    expect(sprechbar('45 : 8 = 5')).toBe('45 geteilt durch 8 = 5');
    expect(sprechbar('240:5')).toBe('240 geteilt durch 5');
    for (let m = 0; m < 1440; m++) expect(sprechbar(uhrText(m))).not.toContain('geteilt');
  });
  it('im Uhr-Karussell kommt nirgends „geteilt durch“ vor', () => {
    const rng = createRng(8);
    for (const stufe of STUFEN)
      for (let i = 0; i < 400; i++) {
        const a = baueUhr(stufe, rng);
        const texte = [a.text, a.sprechtext, a.erklaerung?.idee ?? '', ...(a.erklaerung?.schritte ?? [])];
        for (const t of texte) expect(sprechbar(t)).not.toContain('geteilt');
      }
  });
});

describe('119 Knobelzelt: Eisbude', () => {
  it('mit Sahne zur Wahl fragt der erste Schritt nach „ohne Sahne“', () => {
    const rng = createRng(9);
    for (const stufe of [1, 2, 3] as const)
      for (let i = 0; i < 300; i++)
        for (const bauer of KNOBEL_ARTEN) {
          const a = bauer(rng, stufe);
          if (a.id !== 'eis') continue;
          const sorten = Number(/(\d+) Sorten/.exec(a.geschichte)?.[1]);
          const waffeln = Number(/(\d+) Waffeln/.exec(a.geschichte)?.[1]);
          const sahne = a.geschichte.includes('Sahne');
          expect(a.schritte[0]?.frage.includes('ohne Sahne')).toBe(sahne);
          expect(a.schritte[0]?.antwort).toBe(sorten);
          expect(a.schritte[1]?.antwort).toBe(sorten * waffeln * (sahne ? 2 : 1));
        }
  });
});

describe('120 Subtraktionshilfe', () => {
  it('rechnet nie mit negativen Ziffern und kommt immer zum richtigen Ergebnis', () => {
    for (const v of ['abziehen-entbuendeln', 'abziehen-erweitern', 'ergaenzen-entbuendeln', 'ergaenzen-erweitern', 'ergaenzen-auffuellen'] as const)
      for (let a = 412; a <= 980; a++)
        for (let b = 126; b <= a - 60; b += 1) {
          const s = subtraktionsSchritte(a, b, v);
          if (Number(s.map((x) => x.ziffer).reverse().join('')) !== a - b) throw new Error(`${a} − ${b} (${v}): falsches Ergebnis`);
          if (s.some((x) => /[-−]\d/.test(x.text) || x.ziffer < 0 || x.ziffer > 9)) throw new Error(`${a} − ${b} (${v}): ${s.map((x) => x.text).join(' ')}`);
        }
  }, 60_000);
  it('erklärt das Entbündeln über die Null', () => {
    const s = subtraktionsSchritte(900, 469, 'abziehen-entbuendeln').map((x) => x.text);
    expect(s[0]).toBe('Einer: 0 − 9 geht nicht, und bei den Zehnern steht 0. Erst 1 Hunderter in 10 Zehner entbündeln, dann 1 Zehner in 10 Einer. Jetzt 10 − 9 = 1, und es bleiben 9 Zehner.');
    expect(s.slice(1)).toEqual(['Zehner: 9 − 6 = 3.', 'Hunderter: 8 − 4 = 4.']);
    expect(subtraktionsSchritte(1000, 1, 'abziehen-entbuendeln').map((x) => x.ziffer).reverse().join('')).toBe('999');
  });
});
