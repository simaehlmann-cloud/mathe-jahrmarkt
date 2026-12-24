/** Befunde der Prüfung vom 23.12.2026 (Änderungsliste 128–136 und 147), soweit ohne Bildschirm prüfbar. */
import { gunzipSync } from 'fflate';
import { jsPDF } from 'jspdf';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { budeDefinition } from '../src/buden';
import { gegriffenerZeiger } from '../src/domain/aufgaben/groessen';
import type { Baustein } from '../src/domain/elternbericht';
import { createRng } from '../src/domain/rng';
import { Rundensteuerung } from '../src/domain/runde';
import { entschluesseln, leseUmschlag, verschluesseln } from '../src/schule/dienste/schulkrypto';
import { berichtPdf } from '../src/services/pdf';
import { alleTexte, brauchtEigeneSchrift, pdfSchrift, zusammengesetzt } from '../src/services/pdfschrift';

const NAMEN = ['Şeyma', 'Çağrı', 'Łukasz', 'Đurđa', 'Ivančić', 'Ştefan', 'Ấn', 'Олена'];

describe('128 Runde, die während der Animation verlassen wird', () => {
  const runde = () => {
    const def = budeDefinition('achterbahn');
    let t = 1_000_000;
    return new Rundensteuerung({ bude: 'achterbahn', stufe: 'silber', rng: createRng(3), erzeuge: def.erzeuge, aehnlich: def.aehnlich, gewichtung: def.gewichtung([]), jetzt: () => (t += 5000) });
  };
  it('gilt direkt nach der letzten Antwort als fertig, vorher nicht', () => {
    const r = runde();
    for (let i = 0; i < r.anzahl; i++) {
      expect(r.alleBeantwortet).toBe(false);
      r.antworte(r.aktuelle.antwort, 5000);
      if (i + 1 < r.anzahl) {
        // Zwischenstand ist sofort vollständig, auch ohne die nächste Aufgabe
        expect(r.zwischenstand()?.gestellt).toBe(i + 1);
        r.weiter();
      }
    }
    expect(r.alleBeantwortet).toBe(true);
    expect(r.zwischenstand()).toBeUndefined();
    expect(r.ergebnis().richtig).toBe(r.anzahl);
  });
});

describe('133 Namen im PDF', () => {
  it('erkennt, wann die eigene Schrift nötig ist', () => {
    for (const n of NAMEN) expect(brauchtEigeneSchrift(['Klasse 4a', n]), n).toBe(true);
    for (const n of ['Zoë', 'Ömer', 'Jürgen', 'Groß', 'Renée', 'Iñaki', 'Søren', '„Lea“ – 5 €', '3 · 4 : 2 × 5 ÷ 1']) expect(brauchtEigeneSchrift([n]), n).toBe(false);
  });
  it('die beigelegte Schrift kennt alle Buchstaben und hat zwei Stärken', async () => {
    const doc = new jsPDF();
    expect(await pdfSchrift(doc, ['Mia'])).toBe('helvetica');
    expect(await pdfSchrift(doc, NAMEN)).toBe('Nunito');
    for (const stil of ['normal', 'bold']) {
      doc.setFont('Nunito', stil);
      const karte = (doc.getFont() as unknown as { metadata: { cmap: { unicode: { codeMap: Record<number, number> } } } }).metadata.cmap.unicode.codeMap;
      const text = `${NAMEN.join('')}ŞşĞğİıŁłĐđĆćČčŠšŽžŃńĄąĘęŚśŹźŻżŐőŰűŘřĚěȚțȘșĀāĒēЄєЇїҐґЎў„“–−·×÷€…`;
      expect([...text].filter((z) => !karte[z.codePointAt(0) as number]), stil).toEqual([]);
    }
  });
  it('setzt getrennte Zeichen zusammen und lässt Zahlen und Ampeln in Ruhe', () => {
    expect(zusammengesetzt({ a: ['Zoe\u0308', 3, null, undefined], b: { c: 'S\u0327eyma' } })).toEqual({ a: ['Zoë', 3, null, undefined], b: { c: 'Şeyma' } });
    expect(alleTexte([{ a: 'x', b: ['y', 1] }, 'z'])).toEqual(['x', 'y', 'z']);
  });
  it('Bericht mit und ohne besondere Zeichen', async () => {
    const mit = (name: string): Baustein[] => [{ art: 'titel', text: `Bericht für ${name}` } as Baustein];
    const latein = new TextDecoder('latin1');
    expect(latein.decode(await berichtPdf(mit('Mia')))).not.toContain('Nunito');
    expect(latein.decode(await berichtPdf(mit('Şeyma')))).toContain('Nunito');
    // „Zoë“ aus zwei Zeichen bleibt bei der eingebauten Schrift
    expect(latein.decode(await berichtPdf(mit('Zoe\u0308')))).not.toContain('Nunito');
  });
});

describe('134 Schuldateien auf älteren iPads', () => {
  afterEach(() => vi.unstubAllGlobals());
  const inhalt = { klasse: '4a', kinder: Array.from({ length: 32 }, (_, i) => ({ name: `Kind ${i}`, taler: i * 7 })) };
  it('lassen sich ohne DecompressionStream öffnen', async () => {
    const text = await verschluesseln(inhalt, 'test', 'x', '1234', 0, 1000);
    expect(leseUmschlag(text).gz).toBe(true);
    vi.stubGlobal('DecompressionStream', undefined);
    expect(await entschluesseln(leseUmschlag(text), '1234')).toEqual(inhalt);
  });
  it('und umgekehrt: ohne CompressionStream geschrieben, überall lesbar', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const text = await verschluesseln(inhalt, 'test', 'x', '1234', 0, 1000);
    vi.unstubAllGlobals();
    expect(await entschluesseln(leseUmschlag(text), '1234')).toEqual(inhalt);
  });
  it('beide Entpacker liefern dasselbe', async () => {
    const roh = new TextEncoder().encode(JSON.stringify(inhalt));
    const gz = new Uint8Array(await new Response(new Blob([roh]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    expect(gunzipSync(gz)).toEqual(roh);
  });
});

describe('147 Uhr-Karussell: Welcher Zeiger wird gegriffen?', () => {
  it('am Anfang (beide auf 12): innen der kurze, außen der lange', () => {
    for (const g of [0, 5, 10, 350, 355]) {
      expect(gegriffenerZeiger(g, 0, true), `${g}°`).toBe('stunde');
      expect(gegriffenerZeiger(g, 0, false), `${g}°`).toBe('minute');
    }
  });
  it('sonst innen der nähere, außen immer der lange', () => {
    // 3:30 – kurzer Zeiger bei 105°, langer bei 180°
    expect(gegriffenerZeiger(105, 210, true)).toBe('stunde');
    expect(gegriffenerZeiger(178, 210, true)).toBe('minute');
    expect(gegriffenerZeiger(105, 210, false)).toBe('minute');
    // 11:55 – fast übereinander, über die 12 hinweg gerechnet
    expect(gegriffenerZeiger(2, 715, true)).toBe('stunde');
    // Jede volle Stunde und jede halbe: Wer genau auf den kurzen Zeiger tippt, bekommt ihn
    for (let t = 0; t < 720; t += 5) expect(gegriffenerZeiger((t * 0.5) % 360, t, true), String(t)).toBe('stunde');
  });
});
