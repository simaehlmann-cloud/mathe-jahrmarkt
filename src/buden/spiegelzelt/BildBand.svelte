<script lang="ts">
  import type { Aufgabe } from '../../domain/aufgaben/typen';
  /** Zelt-Dekorateur: Zeltbahn mit Bandornament; Lücke als „?“, beim Fehlerfinden mit Nummern. */
  let { aufgabe, zustand, gewaehlt }: { aufgabe: Aufgabe; zustand: '' | 'richtig' | 'falsch'; gewaehlt: number | null } = $props();
  const d = $derived(aufgabe.art === 'auswahl' ? aufgabe.daten : {});
  const folge = $derived((d.folge as string[] | undefined) ?? []);
  const luecke = $derived(Number(d.luecke ?? -1));
  const nummern = $derived(d.nummern === true);
  const FARBEN = ['#d92f45', '#3c78d8', '#2f7d47', '#7b5ea7'];
  // Gleiches Bild, gleiche Farbe: Die Farbe gehört zum Muster. Dreht oder spiegelt sich ein Bild, bleibt es einfarbig.
  const zeichen = $derived([...new Set(folge)]);
  const einfarbig = $derived(aufgabe.art === 'auswahl' && (aufgabe.form === 'drehfolge' || aufgabe.form === 'abbildung'));
  const farbe = (z: string): string => FARBEN[einfarbig ? 1 : Math.max(0, zeichen.indexOf(z)) % FARBEN.length] ?? '#1f2a6b';
  const antwortBild = $derived(zustand === 'richtig' && gewaehlt !== null ? (aufgabe.labels?.[gewaehlt] ?? '?') : '?');
</script>

<div class="bahn" style="--n: {folge.length}" role="img" aria-label="Bandornament: {folge.map((z, i) => (i === luecke ? 'Lücke' : z)).join(' ')}">
  {#each folge as z, i (i)}
    <div class="feld" class:luecke={i === luecke} class:markiert={nummern && gewaehlt === i + 1}>
      <span style="color: {i === luecke && antwortBild === '?' ? '#1f2a6b' : farbe(i === luecke ? antwortBild : z)}">{i === luecke ? antwortBild : z}</span>
      {#if nummern}<small>{i + 1}</small>{/if}
    </div>
  {/each}
</div>

<style>
  .bahn {
    /* Immer alle Bilder in einer Reihe, auch auf schmalen Handys: Ein Band hat keine zweite Zeile */
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 52px));
    justify-content: center;
    gap: clamp(1px, 0.8vw, 4px);
    width: 100%;
    padding: 14px clamp(4px, 2vw, 10px);
    background: repeating-linear-gradient(90deg, #fffdf7 0 30px, #f6e7c8 30px 60px);
    border-top: 10px solid #e23a4e;
    border-bottom: 10px solid #e23a4e;
    border-radius: 8px;
  }
  .feld {
    aspect-ratio: 1;
    display: grid;
    place-items: center;
    position: relative;
    font-size: clamp(18px, 6.4vw, 38px);
    line-height: 1;
    border-radius: 8px;
  }
  .feld.luecke {
    border: 3px dashed #1f2a6b;
    background: #fff;
  }
  .feld.markiert {
    outline: 3px solid #e23a4e;
  }
  small {
    position: absolute;
    bottom: -14px;
    font-size: 0.7rem;
    font-weight: 900;
  }
</style>
