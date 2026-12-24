/**
 * Externe Tastatur für Ziffernfelder: Ziffern, Löschen und Enter für „OK“ – ohne dass das Feld angetippt sein muss.
 * Steht die Tastatur-Markierung auf einem Knopf (mit Tab angesteuert), löst Enter diesen Knopf aus, zum Beispiel
 * „Vorlesen“ oder „Zurück“. Tippt das Kind danach wieder Ziffern, gehört Enter wieder zum Feld.
 */
export interface Zahlentasten {
  ziffer: (z: string) => void;
  loeschen: () => void;
  ok: () => void;
}

export function aufKnopf(ziel: EventTarget | null): boolean {
  if (!(ziel instanceof HTMLElement) || !ziel.closest('button, a, summary, select, [role="button"], [role="radio"]')) return false;
  try {
    return ziel.matches(':focus-visible');
  } catch {
    // Vor iOS 15.4 kennt Safari „:focus-visible“ nicht
    return false;
  }
}

/** Hört auf die Tastatur; die Rückgabe meldet wieder ab. */
export function zahlentasten(t: Zahlentasten): () => void {
  let getippt = false;
  const fokus = () => (getippt = false);
  const taste = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (/^\d$/.test(e.key)) {
      getippt = true;
      t.ziffer(e.key);
    } else if (e.key === 'Backspace') {
      getippt = true;
      t.loeschen();
    } else if (e.key === 'Enter') {
      if (!getippt && aufKnopf(e.target)) return;
      t.ok();
    } else return;
    e.preventDefault();
  };
  window.addEventListener('keydown', taste);
  window.addEventListener('focusin', fokus);
  return () => {
    window.removeEventListener('keydown', taste);
    window.removeEventListener('focusin', fokus);
  };
}
