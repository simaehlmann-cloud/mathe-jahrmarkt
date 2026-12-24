/**
 * Schrift für PDFs. Die eingebaute PDF-Schrift (Helvetica) kennt nur westeuropäische Zeichen; aus „Şeyma“ wurde
 * „^eyma“, aus „Łukasz“ „Aukasz“. Kommt in einem Dokument ein anderes Zeichen vor (türkisch, polnisch, kroatisch,
 * rumänisch, vietnamesisch, kyrillisch …), wird das ganze Dokument mit Nunito gesetzt, der Schrift der App.
 * Sie liegt als kleine Auswahl bei (src/services/schrift, SIL Open Font License) und wird nur dann geladen.
 */
import type { jsPDF } from 'jspdf';

/** Diese Zeichen druckt Helvetica richtig: Latin-1 und die üblichen Satzzeichen. */
const HELVETICA = /^[\u0009\u000a\u0020-\u007e\u00a0-\u00ff–—‘’‚“”„†‡•…‰‹›€™]*$/;

export const brauchtEigeneSchrift = (texte: readonly string[]): boolean => texte.some((t) => !HELVETICA.test(t));

const base64 = (datenUrl: string): string => datenUrl.slice(datenUrl.indexOf(',') + 1);

/** Meldet die passende Schrift am Dokument an und liefert ihren Namen für `setFont`. */
export async function pdfSchrift(doc: jsPDF, texte: readonly string[]): Promise<string> {
  if (!brauchtEigeneSchrift(texte)) return 'helvetica';
  const [normal, fett] = await Promise.all([import('./schrift/nunito-500.ttf?inline'), import('./schrift/nunito-800.ttf?inline')]);
  doc.addFileToVFS('nunito-500.ttf', base64(normal.default));
  doc.addFont('nunito-500.ttf', 'Nunito', 'normal');
  doc.addFileToVFS('nunito-800.ttf', base64(fett.default));
  doc.addFont('nunito-800.ttf', 'Nunito', 'bold');
  return 'Nunito';
}

/** Buchstabe und Zeichen darüber zu einem Zeichen zusammenfassen („e“ + Punkte → „ë“), sonst druckt das PDF beide nebeneinander. */
export function zusammengesetzt<T>(x: T): T {
  if (typeof x === 'string') return x.normalize('NFC') as T;
  if (Array.isArray(x)) return x.map((y) => zusammengesetzt(y) as unknown) as T;
  if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, zusammengesetzt(v as unknown)])) as T;
  return x;
}

/** Alle Texte aus verschachtelten Daten (Bausteine eines Berichts, Kärtchen). */
export function alleTexte(x: unknown): string[] {
  if (typeof x === 'string') return [x];
  if (Array.isArray(x)) return x.flatMap(alleTexte);
  if (x && typeof x === 'object') return Object.values(x).flatMap(alleTexte);
  return [];
}
