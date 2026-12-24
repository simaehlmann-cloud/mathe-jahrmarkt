<script lang="ts">
  import { mehrzahl } from '../../domain/mehrzahl';
  import type { Snippet } from 'svelte';
  import Figur from '../grafik/Figur.svelte';
  import { app, type Bildschirm } from '../zustand.svelte';
  import { rang } from '../../domain/rang';
  import { neueKarten } from '../../domain/belohnungen';
  import Icon from './Icon.svelte';
  import { faellige } from '../../domain/fundbuero';
  import { SCHULE } from '../../ausgabe';

  /** Kopfzeile mit Zurück, Titel, Talern, Ton und dem Menü hinter der eigenen Figur. */
  let { titel, zurueck, mitte }: { titel?: string; zurueck?: () => void; mitte?: Snippet } = $props();
  let p = $derived(app.profil);
  let r = $derived(p ? rang(p) : null);
  let neu = $derived(p ? neueKarten(p).length : 0);
  let offen = $state(false);
  let fund = $derived(p ? faellige(p.fundbuero, Date.now()).length : 0);
  function gehe(b: Bildschirm) {
    offen = false;
    app.zeige(b);
  }
</script>

<header>
  <div class="links" class:mit-knopf={zurueck}>
    {#if zurueck}
      <button class="rund" onclick={zurueck} aria-label="Zurück"><Icon name="zurueck" /></button>
    {/if}
    {#if titel}<h1>{titel}</h1>{/if}
    {@render mitte?.()}
  </div>
  <div class="rechts">
    {#if p}
      <span class="taler" aria-label="{p.taler} Taler"><Icon name="taler" groesse={26} />{p.taler}</span>
    {/if}
    <div class="ton" role="group" aria-label="Ton">
      <button
        class="schalter"
        class:an={app.einstellungen.musikAn}
        aria-pressed={app.einstellungen.musikAn}
        aria-label="Musik"
        onclick={() => app.aendereEinstellungen({ musikAn: !app.einstellungen.musikAn })}
      ><Icon name={app.einstellungen.musikAn ? 'musik' : 'musikAus'} groesse={20} /></button>
      <button
        class="schalter"
        class:an={app.einstellungen.stimmeAn}
        aria-pressed={app.einstellungen.stimmeAn}
        aria-label="Vorlesen"
        onclick={() => {
          const an = !app.einstellungen.stimmeAn;
          app.aendereEinstellungen({ stimmeAn: an });
          if (an) app.sprich('Hallo! Ich lese dir jetzt vor.');
          else void app.sprache.stopp();
        }}
      ><Icon name={app.einstellungen.stimmeAn ? 'laut' : 'stumm'} groesse={20} /></button>
    </div>
    {#if p}
      <!-- Wer spielt gerade? Figur und Name, ein Tipp öffnet den Spielerwechsel (seit 0.14) -->
      <button class="spieler-knopf" onclick={() => { offen = false; app.wechsel = 'knopf'; }} aria-label={SCHULE ? `Abmelden, jetzt spielt ${p.name}` : `Spieler wechseln, jetzt spielt ${p.name}`}>
        <Figur figur={p.figur} groesse={34} aussehen={p.aussehen} />
        <span class="name">{p.name}</span>
        {#if !SCHULE}<Icon name="wechseln" groesse={16} />{/if}
      </button>
      <button class="menue-knopf" onclick={() => (offen = !offen)} aria-label={neu ? `Menü, ${neu} neue Sammelkarten` : 'Menü'} aria-expanded={offen} aria-haspopup="true">
        <Icon name="menue" groesse={20} />
        {#if neu}<span class="marke" aria-hidden="true"></span>{/if}
      </button>
    {:else}
      <button class="rund schloss" onclick={() => app.zeige({ name: SCHULE ? 'lehrer' : 'eltern' })} aria-label={SCHULE ? 'Lehrerbereich' : 'Elternbereich'}><Icon name="schloss" groesse={20} /></button>
    {/if}
  </div>
  {#if offen && p}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="menue-schleier" onclick={() => (offen = false)}></div>
    <nav class="menue" aria-label="Menü">
      <div class="wer">
        <Figur figur={p.figur} groesse={52} aussehen={p.aussehen} />
        <div>
          <strong>{p.name}</strong>
          <span class="rang"><Icon name="stern" groesse={16} /> {r?.name} · {mehrzahl(r?.sterne ?? 0, 'Stern', 'Sterne')}</span>
          {#if r?.naechster}<small>noch {r.fehlen} bis {r.naechster}</small>{/if}
        </div>
      </div>
      <button onclick={() => gehe({ name: 'figur' })}><Figur figur={p.figur} groesse={22} aussehen={p.aussehen} />Figur gestalten</button>
      <button onclick={() => gehe({ name: 'profil' })}><Icon name="profil" groesse={22} />Mein Mathe-Profil</button>
      <button onclick={() => gehe({ name: 'album' })}><Icon name="album" groesse={22} />Sammelalbum{#if neu}<span class="punkt">{neu} neu</span>{/if}</button>
      <button onclick={() => gehe({ name: 'blitz' })}><Icon name="blitz" groesse={22} />Blitzrechnen</button>
      {#if !SCHULE}<button onclick={() => gehe({ name: 'duell' })}><Icon name="duell" groesse={22} />Geschwister-Duell</button>{/if}
      <button onclick={() => { app.rundgang = true; gehe({ name: 'jahrmarkt' }); }}><Icon name="karte" groesse={22} />Rundgang mit Flinka</button>
      <button onclick={() => gehe({ name: 'ueber' })}><Icon name="info" groesse={22} />Über Mathe-Jahrmarkt</button>
      <button onclick={() => gehe({ name: 'knobel' })}><Icon name="raetsel" groesse={22} />Knobelzelt</button>
      <button onclick={() => gehe({ name: 'fundbuero' })}><Icon name="kiste" groesse={22} />Fundbüro{#if fund}<span class="punkt">{fund} zum Abholen</span>{/if}</button>
      <button onclick={() => gehe({ name: 'bauplatz' })}><Icon name="block" groesse={22} />Bauplatz</button>
      <button onclick={() => gehe({ name: 'insel' })}><Icon name="insel" groesse={22} />Bauinsel</button>
      <button onclick={() => gehe({ name: 'check' })}><Icon name="check" groesse={22} />Jahrmarkt-Check</button>
      {#if SCHULE}
        <!-- Schulversion: kein Lehrerbereich im Menü der Kinder (er liegt auf dem Startbildschirm) -->
        <button onclick={() => { offen = false; app.wechsel = 'knopf'; }}><Icon name="zurueck" groesse={22} />Abmelden</button>
      {:else}
        <button onclick={() => gehe({ name: 'start' })}><Icon name="zurueck" groesse={22} />Startbildschirm · Spieler wechseln</button>
        <button class="leise" onclick={() => gehe({ name: 'eltern' })}><Icon name="schloss" groesse={20} />Elternbereich</button>
      {/if}
    </nav>
  {/if}
</header>

<style>
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: var(--oben) var(--rand-r) 8px var(--rand);
    position: relative;
    z-index: 5;
  }
  .links,
  .rechts {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .links {
    flex: 1;
  }
  .links > :global(.rund) {
    flex: none;
  }
  /* Der Zurück-Knopf behält immer seinen Platz, auch neben vielen Talern und einem langen Namen */
  .links.mit-knopf {
    min-width: 48px;
  }
  /* Wird es eng (kleines Handy, große Schrift), gibt der Name nach – Menü, Taler und Ton bleiben im Bild */
  .rechts {
    flex: 0 1 auto;
  }
  .taler,
  .menue-knopf {
    flex: none;
  }
  h1 {
    font-size: clamp(1.3rem, 4.5vw, 1.9rem);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .menue-knopf {
    display: flex;
    align-items: center;
    gap: 2px;
    border: 3px solid var(--tinte);
    background: var(--papier);
    color: var(--tinte);
    padding: 0 8px 0 2px;
    border-radius: 24px;
    min-height: 44px;
  }
  .menue-knopf {
    position: relative;
    padding: 0 10px;
    justify-content: center;
    min-width: 44px;
  }
  .spieler-knopf {
    display: flex;
    align-items: center;
    gap: 4px;
    border: 3px solid var(--tinte);
    background: #fff6d6;
    color: var(--tinte);
    padding: 0 8px 0 2px;
    border-radius: 24px;
    min-height: 44px;
    font: inherit;
    font-weight: 900;
    min-width: 0;
  }
  .spieler-knopf .name {
    min-width: 0;
    max-width: 6.5em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* Bewusst ruhig: kleiner goldener Punkt statt roter Zahl – nichts soll drängeln */
  .marke {
    position: absolute;
    top: -2px;
    right: -2px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #ffc62b;
    border: 2px solid var(--tinte);
  }
  .punkt {
    margin-left: auto;
    padding: 1px 8px;
    border-radius: 10px;
    background: #ffe7a0;
    color: var(--tinte);
    font-size: 0.8rem;
  }
  .menue-schleier {
    position: fixed;
    inset: 0;
    z-index: 40;
  }
  .menue {
    position: absolute;
    right: var(--rand-r);
    top: calc(100% - 2px);
    z-index: 41;
    width: min(20rem, calc(100vw - 32px));
    display: grid;
    gap: 4px;
    padding: 10px;
    background: var(--papier);
    border: 3px solid var(--tinte);
    border-radius: 18px;
    box-shadow: 0 6px 0 var(--tinte);
    /* Lange Menüs (quer gehaltenes Handy) dürfen blättern */
    max-height: calc(100dvh - 11rem - var(--oben, 0px));
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  /* Wenig Höhe: zwei Spalten, damit alles ohne Blättern sichtbar ist */
  @media (orientation: landscape) and (max-height: 54rem) and (min-width: 36rem) {
    .menue {
      grid-template-columns: 1fr 1fr;
      width: min(36rem, calc(100vw - 32px));
    }
    .menue .wer {
      grid-column: 1 / -1;
    }
  }
  .wer {
    display: flex;
    gap: 10px;
    align-items: center;
    padding: 4px 6px 10px;
    border-bottom: 2px dashed #c9cde3;
    margin-bottom: 4px;
  }
  .wer div {
    display: grid;
  }
  .wer strong {
    font-size: 1.2rem;
  }
  .rang {
    display: flex;
    align-items: center;
    gap: 4px;
    font-weight: 900;
    color: var(--markise-dunkel);
  }
  .wer small {
    color: var(--tinte-weich);
    font-weight: 700;
  }
  .menue > button {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    padding: 6px 12px;
    border: 0;
    border-radius: 12px;
    background: none;
    color: var(--tinte);
    font: inherit;
    font-weight: 900;
    font-size: 1.1rem;
    text-align: left;
  }
  .menue > button:hover,
  .menue > button:focus-visible {
    background: #fff4c2;
  }
  .menue > button.leise {
    font-weight: 700;
    font-size: 1rem;
    color: var(--tinte-weich);
  }
  .taler {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-weight: 900;
    font-size: 1.15rem;
    background: var(--papier);
    border-radius: 20px;
    padding: 4px 12px 4px 6px;
    border: 3px solid var(--tinte);
    min-height: 40px;
  }
  .ton {
    display: flex;
    border: 3px solid var(--tinte);
    border-radius: 22px;
    background: var(--papier);
    overflow: hidden;
    flex: none;
  }
  .schalter {
    width: 40px;
    height: 40px;
    display: grid;
    place-items: center;
    border: 0;
    background: none;
    color: var(--tinte);
    opacity: 0.55;
    padding: 0;
  }
  .schalter + .schalter {
    border-left: 2px solid var(--tinte);
  }
  .schalter.an {
    opacity: 1;
    background: var(--senf);
  }
  .schloss {
    width: 40px;
    height: 40px;
    opacity: 0.85;
  }
  @media (max-width: 430px) {
    header {
      gap: 6px;
    }
    .links,
    .rechts {
      gap: 6px;
    }
    h1 {
      font-size: 1.15rem;
    }
    .menue-knopf {
      min-width: 40px;
      padding: 0 8px;
    }
    /* Schmal: Name klein unter der Figur, damit Zurück, Taler und Ton daneben Platz haben */
    .spieler-knopf {
      flex-direction: column;
      justify-content: center;
      gap: 0;
      padding: 1px 6px 2px;
      border-radius: 16px;
    }
    .spieler-knopf :global(svg:first-child) {
      width: 26px;
      height: 26px;
    }
    .spieler-knopf .name {
      font-size: 0.68rem;
      line-height: 1;
      /* Nie breiter als der Knopf, sonst ragt der Name heraus */
      max-width: min(4.4rem, 100%);
    }
    .spieler-knopf :global(svg:last-child) {
      display: none;
    }
    .rechts :global(.rund) {
      width: 40px;
      height: 40px;
    }
    .schalter {
      width: 34px;
      height: 36px;
    }
    .taler {
      font-size: 1rem;
      padding: 2px 8px 2px 4px;
    }
  }
  /* Sehr schmal (iPhone SE der ersten Generation, geteilter Bildschirm): alles etwas enger, damit nichts übereinander liegt */
  @media (max-width: 350px) {
    header,
    .links,
    .rechts {
      gap: 4px;
    }
    .taler {
      font-size: 14px;
      padding: 2px 6px 2px 3px;
      gap: 2px;
    }
    .taler :global(svg) {
      width: 20px;
      height: 20px;
    }
    .schalter {
      width: 29px;
    }
    .spieler-knopf {
      padding: 1px 3px 2px;
      min-width: 38px;
    }
    .menue-knopf {
      min-width: 38px;
      padding: 0 5px;
    }
  }
</style>
