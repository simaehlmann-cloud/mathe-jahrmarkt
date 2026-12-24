<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { budeDefinition } from '../../buden';
  import type { BudeSzene } from '../../buden/typen';
  import type { Aufgabe } from '../../domain/aufgaben/typen';
  import { STUFEN_NAME, budeInfo, type Stufe } from '../../domain/buden';
  import { rundeVerbuchen } from '../../domain/fortschritt/fortschritt';
  import { stufeFreigabe } from '../../domain/fortschritt/kaufgrenze';
  import { URSACHE_HINWEIS } from '../../domain/lernprofil/fehlerursache';
  import { createRng, randomSeed } from '../../domain/rng';
  import { Rundensteuerung } from '../../domain/runde';
  import { vibriere } from '../../services/haptik';
  import Icon from '../components/Icon.svelte';
  import { BUDE_FARBE, BUDE_FEST, BUDE_WIEDER_AN } from '../geschichte';
  import { AUFTRAG_BLOECKE, AUFTRAG_TALER, BONUS_BLOECKE, auftragPruefen, tagKennung } from '../../domain/auftraege';
  import { bloeckeFuerRunde } from '../../domain/bau';
  import { rang } from '../../domain/rang';
  import { mitPause, ohnePause, pauseFuer } from '../../domain/pause';
  import { KARTEN, WOCHENZIEL_BLOECKE, wochenzielBelohnung } from '../../domain/belohnungen';
  import { app } from '../zustand.svelte';
  import { TALER_PRO_FUNDSACHE, abholStapel, beantwortet, legeAb } from '../../domain/fundbuero';

  let props: { bude: string; stufe: Stufe; fortsetzen?: boolean; fundbuero?: boolean } = $props();
  // Der Bildschirm wird für jede Runde neu erzeugt ({#key} in App.svelte), Bude und Stufe stehen daher fest.
  const { bude, stufe, fortsetzen, fundbuero } = (() => ({ bude: props.bude, stufe: props.stufe, fortsetzen: props.fortsetzen === true, fundbuero: props.fundbuero === true }))();

  const info = budeInfo(bude);
  const def = budeDefinition(bude);
  const profilStart = app.profil;
  /** Diese Runde gehört diesem Kind. Nach einem Wechsel wird nichts mehr gebucht. */
  const meinProfil = app.bestand.aktiv;
  const ersteRunde = !profilStart || Object.values(profilStart.fortschritt[bude] ?? {}).every((s) => !s || s.gespielt === 0);
  const rng = createRng(randomSeed());
  // Fundbüro: die fälligen Aufgaben dieser Bude und Stufe, jeweils als ähnliche Aufgabe mit neuen Zahlen
  const fundsachen = fundbuero && profilStart ? (abholStapel(profilStart.fundbuero, Date.now()).find((x) => x.bude === bude && x.stufe === stufe)?.sachen ?? []) : [];
  const vorgaben = fundsachen.map((f) => {
    try {
      return def.aehnlich(f.aufgabe, rng);
    } catch {
      return f.aufgabe;
    }
  });
  let fundErledigt = 0;
  // Unterbrochene Runde fortsetzen, sonst einen alten Zwischenstand verwerfen (neu starten)
  const pause = fortsetzen && !fundbuero && profilStart ? pauseFuer(profilStart, bude, stufe, Date.now()) : undefined;
  if (!pause && !fundbuero && profilStart && profilStart.pausen.some((q) => q.bude === bude && q.stufe === stufe)) app.aendereProfil((q) => ohnePause(q, bude, stufe));
  const runde = new Rundensteuerung({
    bude,
    stufe,
    rng,
    erzeuge: def.erzeuge,
    aehnlich: def.aehnlich,
    gewichtung: def.gewichtung(profilStart?.ereignisse ?? []),
    probe: !pause && !fundbuero && ersteRunde ? def.probe(rng) : undefined,
    fortsetzen: pause,
    verlauf: profilStart?.verlauf[bude],
    vorgaben: fundbuero ? vorgaben : undefined,
  });
  const anzahl = runde.anzahl;

  let host: HTMLDivElement;
  let szene: BudeSzene | undefined;
  let aufgabe = $state<Aufgabe>(runde.aktuelle);
  /** Lange Zahlwörter dürfen an den Wortteilen umbrechen (fünfhundert-dreiund-zwanzig). */
  let anzeige = $derived(
    aufgabe.art === 'stellenwert' && aufgabe.form === 'wort'
      ? aufgabe.text.replace(/(tausend|hundert|und)(?=.)/g, '$1\u00AD')
      : `${aufgabe.text}${aufgabe.art === 'mal' || aufgabe.art === 'halbschriftlich' ? ' = ?' : ''}`,
  );
  let phase = $state(runde.aktuellePhase);
  let nummer = $state(runde.nummer);
  let punkte = $state(pause?.punkte ?? 0);
  /** Punkteleiste: füllt sich erst nach der Animation der Bude. */
  let ergebnisse = $state<boolean[]>(pause ? [...pause.ergebnisse] : []);
  /** Dasselbe sofort nach der Antwort – für Auswertung und Zwischenstand, falls das Kind während der Animation geht. */
  const wertung: boolean[] = pause ? [...pause.ergebnisse] : [];
  let hinweis = $state<string | null>(null);
  let hilfe = $state<{ aufgabe: Aufgabe; gewaehlt: number } | null>(null);
  let fundEnde = $state<{ richtig: number; erledigt: number; taler: number } | null>(null);
  let ende = $state<{ punkte: number; richtig: number; taler: number; rekord: boolean; geschafft: boolean; erster: boolean; bloecke: number; auftraege: number; bonus: boolean; neuerRang: string | null; wochenziel: boolean; karten: string[] } | null>(null);
  let bereit = $state(false);
  let fehlerBeimLaden = $state(false);
  let gezeigtUm = 0;
  let verbucht = false;
  /** Sperrt Eingaben während Animation und Auswertung (auch für die Bedienhilfe-Knöpfe). */
  let beschaeftigt = false;
  let zerstoert = false;
  /** Runde abgeschlossen oder verlassen: Was nach einer Animation noch käme, entfällt. */
  let vorbei = false;

  function stelle(a: Aufgabe) {
    aufgabe = a;
    phase = runde.aktuellePhase;
    nummer = runde.nummer;
    szene?.zeige(a);
    szene?.sperre(false);
    beschaeftigt = false;
    gezeigtUm = performance.now();
    if (app.einstellungen.automatischVorlesen) app.sprich(phase === 'probe' ? `Probewurf. ${a.sprechtext}` : a.sprechtext);
  }

  async function antwort(wert: number, bonus = 0) {
    if (!szene || hilfe || ende || beschaeftigt) return;
    beschaeftigt = true;
    szene.sperre(true);
    void app.sprache.stopp();
    const ms = performance.now() - gezeigtUm;
    const a = aufgabe;
    const vorher = phase;
    const nr = nummer;
    const erg = runde.antworte(wert, ms, bonus);
    if (vorher === 'haupt' && !erg.wiederholen) {
      wertung.push(erg.richtig);
      merkeFuersFundbuero(a, nr, erg.richtig, erg.ereignis?.gewertet === true);
    }
    if (erg.richtig) {
      void vibriere('leicht');
      await szene.treffer(wert);
      if (zerstoert || vorbei) return;
      app.spieleKlang('richtig');
      if (phase !== 'probe' && phase !== 'nochmal') ergebnisse = [...ergebnisse, true];
      punkte = runde.punkte;
      if (erg.durchgehalten && app.abzeichenVergeben('durchhalte', bude)) app.melde('Neues Abzeichen: Durchhalten!');
      naechste();
      return;
    }
    app.spieleKlang('fehler');
    await szene.daneben(wert);
    if (zerstoert || vorbei) return;
    if (erg.wiederholen) {
      hinweis = phase === 'probe' ? 'Probier’s noch einmal!' : URSACHE_HINWEIS.zuSchnell;
      setTimeout(() => (hinweis = null), 2200);
      stelle(runde.weiter(true) as Aufgabe);
      return;
    }
    if (phase === 'haupt') ergebnisse = [...ergebnisse, false];
    hinweis = erg.ursache ? URSACHE_HINWEIS[erg.ursache] : null;
    hilfe = { aufgabe: a, gewaehlt: wert };
  }

  /** Fehler kommen ins Fundbüro; beim Abholen wird die Sache weitergeschoben (sofort, auch bei Abbruch). */
  function merkeFuersFundbuero(a: Aufgabe, nr: number, richtig: boolean, gewertet: boolean) {
    const jetzt = Date.now();
    if (fundbuero) {
      const f = fundsachen[nr - 1];
      if (!f) return;
      const r = beantwortet(app.profil?.fundbuero ?? [], f.id, richtig, jetzt);
      if (r.erledigt) fundErledigt++;
      app.aendereProfil((q) => ({ ...q, fundbuero: beantwortet(q.fundbuero, f.id, richtig, jetzt).liste }));
    } else if (!richtig && gewertet) {
      app.aendereProfil((q) => ({ ...q, fundbuero: legeAb(q.fundbuero, bude, stufe, a, jetzt) }));
    }
  }

  function hilfeFertig() {
    hilfe = null;
    hinweis = null;
    naechste();
  }

  function naechste() {
    const n = runde.weiter();
    if (n) stelle(n);
    else beenden();
  }

  function verbuche(): void {
    if (verbucht) return;
    verbucht = true;
    app.ereignisseAnhaengen(runde.ereignisse);
    // Gestellte Aufgaben merken, damit die nächsten Runden Abwechslung bringen
    const v = runde.verlauf;
    app.aendereProfil((q) => ({ ...q, verlauf: { ...q.verlauf, [bude]: v } }));
  }

  /** Runde auswerten und gutschreiben. `still`: ohne Klang und Flinka (das nächste Kind ist schon dran). */
  function beenden(still = false) {
    const p = app.profil;
    if (!p || p.id !== meinProfil || ende || fundEnde) return;
    vorbei = true;
    verbuche();
    if (fundbuero) {
      // Im Fundbüro zählt die Runde nicht für Stufen und Rekorde – es gibt Taler fürs Wiederfinden
      const richtig = wertung.filter(Boolean).length;
      const taler = richtig * TALER_PRO_FUNDSACHE;
      app.aendereProfil((q) => ({ ...q, taler: q.taler + taler }));
      void app.speichereSofort();
      fundEnde = { richtig, erledigt: fundErledigt, taler };
      if (!still) app.spieleKlang('richtig');
      return;
    }
    const r = runde.ergebnis();
    const vorher = ohnePause(app.profil ?? p, bude, stufe);
    const rangVorher = rang(vorher);
    const e = rundeVerbuchen(vorher, r);
    // Blöcke für den Bauplatz und Tagesaufträge
    const bloecke = bloeckeFuerRunde(r.richtig, e.ersterErfolg);
    // Eine Runde über Mitternacht zählt noch für die Aufträge des Tages, an dem sie begann
    const heute = tagKennung(new Date());
    const beginn = tagKennung(new Date(r.start));
    const a = auftragPruefen(e.profil.auftraege, { bude, stufe, richtig: r.richtig }, e.profil.auftraege?.tag === beginn ? beginn : heute);
    const auftragsTaler = (a?.neu.length ?? 0) * AUFTRAG_TALER;
    const auftragsBloecke = (a?.neu.length ?? 0) * AUFTRAG_BLOECKE + (a?.bonus ? BONUS_BLOECKE : 0);
    const mitRunde = { ...e.profil, auftraege: a ? a.stand : e.profil.auftraege };
    // Wochenziel: drei Spieltage in dieser Woche (einmal pro Woche belohnt)
    const mitZiel = wochenzielBelohnung(mitRunde, new Date());
    const wochenziel = !!mitZiel;
    const basis = mitZiel ?? mitRunde;
    const nachher = {
      ...basis,
      taler: basis.taler + auftragsTaler,
      bau: { ...basis.bau, bloecke: basis.bau.bloecke + bloecke + auftragsBloecke },
    };
    const extra = wochenziel ? WOCHENZIEL_BLOECKE : 0;
    app.aendereProfil(() => nachher);
    void app.speichereSofort();
    const rangNachher = rang(nachher);
    ende = {
      punkte: r.punkte,
      richtig: r.richtig,
      taler: e.taler + auftragsTaler,
      rekord: e.neuerRekord,
      geschafft: e.geschafft,
      erster: e.ersterErfolg,
      bloecke: bloecke + auftragsBloecke + extra,
      wochenziel,
      karten: KARTEN.filter((k) => k.hat(nachher) && !k.hat(vorher)).map((k) => k.titel),
      auftraege: a?.neu.length ?? 0,
      bonus: a?.bonus ?? false,
      neuerRang: rangNachher.stufe > rangVorher.stufe ? rangNachher.name : null,
    };
    if (still) return;
    app.spieleKlang(e.geschafft ? 'jubel' : 'richtig');
    if (e.geschafft) void vibriere('erfolg');
    if (e.ersterErfolg) app.flinka = stufe === 'bronze' ? BUDE_WIEDER_AN(info.name) : stufe === 'silber' ? BUDE_FARBE(info.name) : BUDE_FEST(info.name);
  }

  /**
   * Abgebrochene Runde: Antworten zählen fürs Lernprofil, die Runde selbst nicht. Der Stand wird zum Weiterspielen
   * gemerkt. Sind schon alle Aufgaben beantwortet, ist die Runde fertig und wird ganz normal gutgeschrieben.
   */
  function sichereAbbruch() {
    if (app.bestand.aktiv !== meinProfil) return;
    if (runde.alleBeantwortet) {
      beenden(true);
      return;
    }
    vorbei = true;
    verbuche();
    if (fundbuero) return;
    const z = ende ? undefined : runde.zwischenstand();
    if (z) app.aendereProfil((q) => mitPause(q, { ...z, bude, stufe, am: Date.now(), ergebnisse: wertung.slice(0, z.gestellt) }));
  }
  // Spieler wechseln mitten in der Runde: erst für dieses Kind sichern (seit 0.14)
  const meineSicherung = () => {
    if (!ende && !fundEnde) sichereAbbruch();
  };
  app.vorWechsel = meineSicherung;

  function zurueck() {
    // Nach der letzten Aufgabe zeigt Zurück die Auswertung, statt sie zu überspringen
    if (runde.alleBeantwortet && !ende && !fundEnde) {
      hilfe = null;
      hinweis = null;
      void app.sprache.stopp();
      beenden();
      return;
    }
    sichereAbbruch();
    app.zeige(fundbuero ? { name: 'fundbuero' } : { name: 'bude', bude });
  }

  function nochmal() {
    app.zeige({ name: 'spiel', bude, stufe, n: Date.now() });
  }

  onMount(() => {
    const p = app.profil;
    if (!p || !stufeFreigabe(p, bude, stufe, app.paket).frei || (fundbuero && !vorgaben.length)) {
      app.zeige(fundbuero ? { name: 'fundbuero' } : { name: 'bude', bude });
      return;
    }
    def
      .erstelleSzene(host, {
        reduziert: app.einstellungen.animationenReduziert || matchMedia('(prefers-reduced-motion: reduce)').matches,
        onAntwort: (w, bonus) => void antwort(w, bonus),
        klang: (k) => app.spieleKlang(k),
      })
      .then((s) => {
        if (zerstoert) {
          s.zerstoere();
          return;
        }
        szene = s;
        bereit = true;
        if (ersteRunde) app.sprich(def.anleitung);
        stelle(runde.aktuelle);
      })
      .catch((e: unknown) => {
        console.error('Bude konnte nicht starten', e);
        fehlerBeimLaden = true;
      });
  });

  // Zurück-Taste: Runde wie mit dem Zurück-Knopf beenden (Antworten werden verbucht).
  // Während der Hilfe nach Fehlern wird der Druck ignoriert, damit die Hilfe nicht verloren geht.
  app.zurueckAbfangen = () => {
    if (hilfe) return true;
    if (ende || fundEnde) {
      app.zeige(fundEnde ? { name: 'fundbuero' } : { name: 'bude', bude });
      return true;
    }
    zurueck();
    return true;
  };

  onDestroy(() => {
    app.zurueckAbfangen = null;
    if (app.vorWechsel === meineSicherung) app.vorWechsel = null;
    zerstoert = true;
    szene?.zerstoere();
    void app.sprache.stopp();
  });

  const HilfeKomponente = def.hilfe;
</script>

<div class="spiel">
  <div class="leiste">
    <button class="rund" onclick={zurueck} aria-label="Runde beenden und zurück"><Icon name="zurueck" /></button>
    <div class="schild" aria-live="polite" data-aufgabe={aufgabe.id}>
      {#if phase === 'probe'}
        <span class="marke">Probewurf</span>
      {:else if phase === 'nochmal'}
        <span class="marke">Noch eine ähnliche</span>
      {:else if fundbuero}
        <span class="marke">Fundbüro</span>
      {/if}
      <span class="aufgabe" class:lang={anzeige.length > 14}>{anzeige}</span>
    </div>
    <button class="rund" onclick={() => app.sprich(aufgabe.sprechtext, true)} aria-label="Aufgabe vorlesen"><Icon name="laut" /></button>
  </div>
  <div class="status">
    <span class="stufe">{info.name} · {STUFEN_NAME[stufe]}</span>
    <ol class="punkte-reihe" aria-label="Aufgabe {Math.max(nummer, 0)} von {anzahl}">
      {#each Array.from({ length: anzahl }, (_, i) => i) as i (i)}
        <li class:richtig={ergebnisse[i] === true} class:falsch={ergebnisse[i] === false} class:jetzt={i === nummer - 1 && ergebnisse[i] === undefined}></li>
      {/each}
    </ol>
    <span class="zaehler">{punkte} Punkte</span>
  </div>

  <div class="buehne" bind:this={host}>
    {#if !bereit && !fehlerBeimLaden}<p class="laden">{def.ladetext}</p>{/if}
    {#if fehlerBeimLaden}<p class="laden">Die Bude konnte nicht starten. Bitte die App neu öffnen.</p>{/if}
    {#if hinweis && !hilfe}<p class="hinweis" role="status">{hinweis}</p>{/if}
  </div>

  <!-- Für Bildschirmleser und Tastatur: dieselben Antworten als Knöpfe (außer die Bude hat eine eigene Eingabe, z. B. ein Ziffernfeld) -->
  <div class="nur-leser" hidden={def.eigeneBedienung === true}>
    {#each aufgabe.optionen as o (o.wert)}
      <button onclick={() => void antwort(o.wert)} disabled={!bereit || !!hilfe || !!ende || !!fundEnde}>{aufgabe.labels?.[o.wert] ?? (def.antwortText && aufgabe.art === 'gleichheit' && aufgabe.form === 'vergleichen' ? def.antwortText(o.wert) : o.wert)}</button>
    {/each}
  </div>

  {#if hilfe}
    <div class="ebene">
      {#if hinweis}<p class="hinweis oben" role="status">{hinweis}</p>{/if}
      <HilfeKomponente aufgabe={hilfe.aufgabe} gewaehlt={hilfe.gewaehlt} onfertig={hilfeFertig} bild={def.bild} />
    </div>
  {/if}

  {#if fundEnde}
    <div class="ebene">
      <div class="tafel ende" role="dialog" aria-modal="true" aria-labelledby="fund-titel">
        <div class="markise"></div>
        <div class="inhalt">
          <h2 id="fund-titel">{fundEnde.richtig === anzahl ? 'Alles wiedergefunden!' : 'Fundsachen abgeholt'}</h2>
          <p>{fundEnde.richtig} von {anzahl} beim ersten Versuch richtig.</p>
          {#if fundEnde.erledigt}<p>{fundEnde.erledigt === 1 ? 'Eine Aufgabe sitzt jetzt richtig fest' : `${fundEnde.erledigt} Aufgaben sitzen jetzt richtig fest`} und ist aus dem Fundbüro raus.</p>{/if}
          <p class="klein">Richtig gelöste Sachen kommen später noch einmal – so bleibt es im Kopf.</p>
          {#if fundEnde.taler}<p class="taler"><span><Icon name="taler" groesse={26} /> +{fundEnde.taler} Taler</span></p>{/if}
          <div class="knoepfe">
            <button class="ticket rot" onclick={() => app.zeige({ name: 'fundbuero' })}>Zum Fundbüro</button>
          </div>
        </div>
      </div>
    </div>
  {/if}

  {#if ende}
    <div class="ebene">
      <div class="tafel ende" role="dialog" aria-modal="true" aria-labelledby="ende-titel">
        <div class="markise"></div>
        <div class="inhalt">
          <h2 id="ende-titel">{ende.geschafft ? (ende.erster ? `${STUFEN_NAME[stufe]} geschafft!` : 'Stark gespielt!') : 'Runde geschafft!'}</h2>
          {#if ende.rekord}<p class="rekord">Neuer Rekord!</p>{/if}
          <p class="gross">{ende.punkte} Punkte</p>
          <p>{ende.richtig} von {anzahl} beim ersten Versuch richtig.</p>
          <p class="taler"><span><Icon name="taler" groesse={26} /> +{ende.taler} Taler</span>{#if ende.bloecke}<span><Icon name="block" groesse={24} /> +{ende.bloecke} Blöcke</span>{/if}</p>
          {#if ende.auftraege}<p class="auftrag"><Icon name="auftrag" groesse={22} /> {ende.bonus ? 'Alle Tagesaufträge erledigt!' : 'Tagesauftrag erledigt!'}</p>{/if}
          {#if ende.wochenziel}<p class="auftrag"><Icon name="stern" groesse={22} /> Wochenziel geschafft: 3 Spieltage!</p>{/if}
          {#each ende.karten as k (k)}<p class="karte-neu">Neue Sammelkarte: <strong>{k}</strong></p>{/each}
          {#if ende.neuerRang}<p class="rang"><Icon name="stern" groesse={24} /> Neuer Rang: <strong>{ende.neuerRang}</strong></p>{/if}
          {#if !ende.geschafft}<p class="klein">Mit 8 Treffern schaffst du die Stufe. Du kommst näher!</p>{/if}
          <div class="knoepfe">
            <button class="ticket hell" onclick={() => app.zeige({ name: 'bude', bude })}>Zur Bude</button>
            <button class="ticket rot" onclick={nochmal}>Nochmal spielen</button>
          </div>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .spiel {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    position: relative;
    z-index: 1;
  }
  .leiste {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: var(--oben) var(--rand-r) 6px var(--rand);
  }
  .schild {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    background: var(--holz);
    border: 4px solid var(--holz-dunkel);
    border-radius: 12px;
    color: #fff;
    padding: 4px 12px 6px;
    min-height: 64px;
    justify-content: center;
  }
  .aufgabe {
    font-weight: 900;
    font-size: clamp(1.9rem, 7vw, 2.8rem);
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
    text-shadow: 0 3px 0 var(--holz-dunkel);
    hyphens: manual;
    overflow-wrap: anywhere;
    max-width: 100%;
  }
  .aufgabe.lang {
    font-size: clamp(1.35rem, 5.6vw, 2.2rem);
  }
  .marke {
    font-size: 0.9rem;
    font-weight: 800;
    background: var(--senf);
    color: var(--tinte);
    border-radius: 10px;
    padding: 0 8px;
  }
  .status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 0 var(--rand-r) 6px var(--rand);
    font-weight: 800;
    font-size: 0.95rem;
  }
  .punkte-reihe {
    display: flex;
    gap: 5px;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .punkte-reihe li {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2.5px solid var(--tinte);
    background: #fff;
  }
  .punkte-reihe li.richtig {
    background: var(--wiese);
  }
  .punkte-reihe li.falsch {
    background: var(--senf);
  }
  .punkte-reihe li.jetzt {
    background: var(--himmel-hell);
    transform: scale(1.2);
  }
  @media (max-width: 420px) {
    .stufe {
      display: none;
    }
  }
  .buehne {
    flex: 1;
    min-height: 0;
    position: relative;
    margin: 0 var(--rand-r) var(--unten) var(--rand);
    border: 4px solid var(--holz-dunkel);
    border-radius: 14px;
    overflow: hidden;
    background: #f6dfb3;
  }
  .buehne :global(canvas) {
    display: block;
    position: absolute;
    inset: 0;
  }
  .laden {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font-weight: 900;
    font-size: 1.2rem;
  }
  .hinweis {
    position: absolute;
    left: 50%;
    top: 12px;
    transform: translateX(-50%);
    background: var(--papier);
    border: 3px solid var(--tinte);
    border-radius: 14px;
    padding: 6px 14px;
    font-weight: 900;
    z-index: 2;
    white-space: nowrap;
  }
  .hinweis.oben {
    position: static;
    transform: none;
    margin-bottom: 8px;
  }
  .ebene {
    position: absolute;
    inset: 0;
    z-index: 10;
    background: rgb(31 42 107 / 0.35);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: var(--oben) var(--rand-r) var(--unten) var(--rand);
    overflow: auto;
  }
  .ende {
    width: min(100%, 26rem);
    text-align: center;
  }
  .ende .inhalt {
    padding: 14px 18px 18px;
    display: grid;
    gap: 8px;
  }
  .gross {
    font-size: 2.4rem;
    font-weight: 900;
  }
  .rekord {
    font-weight: 900;
    color: var(--markise);
    font-size: 1.3rem;
  }
  .taler {
    display: flex;
    gap: 18px;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    font-weight: 900;
    font-size: 1.2rem;
  }
  .taler span,
  .auftrag,
  .rang {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    justify-content: center;
  }
  .karte-neu {
    font-weight: 800;
    color: #7b5ea7;
  }
  .auftrag {
    font-weight: 900;
    color: var(--wiese-dunkel);
  }
  .rang {
    font-weight: 800;
    font-size: 1.15rem;
    background: #fff4c2;
    border-radius: 12px;
    padding: 6px 10px;
  }
  .klein {
    font-size: 0.95rem;
  }
  .knoepfe {
    display: flex;
    gap: 10px;
    justify-content: center;
    flex-wrap: wrap;
    margin-top: 6px;
  }
</style>
