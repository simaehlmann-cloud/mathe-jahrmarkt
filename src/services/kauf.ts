/**
 * Kauf des Zusatzpakets (Einmalkauf, 3,99 €). Die Oberfläche spricht nur mit dieser Schnittstelle.
 *
 * In der App (iOS und Android) läuft der Kauf über StoreKit 2 bzw. Google Play Billing
 * (Plugin @capgo/native-purchases). Das Produkt muss in App Store Connect und in der
 * Google Play Console mit genau der PRODUKT_ID als „nicht verbrauchbarer“ Einmalkauf angelegt sein.
 * Im Browser während der Entwicklung und in der Test-APK (VITE_TESTKAUF=1) gibt es einen gekennzeichneten Testkauf.
 */
import { Capacitor } from '@capacitor/core';

export const PRODUKT_ID = 'de.maehlmann.mathejahrmarkt.zusatzpaket';
export const PREIS_ANZEIGE = '3,99 €';

export type KaufErgebnis = 'gekauft' | 'ausstehend' | 'abgebrochen' | 'nichtVerfuegbar' | 'nichtGefunden' | 'fehler';

export interface KaufService {
  readonly art: 'store' | 'test' | 'keiner';
  /** Lokalisierter Preis aus dem Store, sonst der geplante Preis. */
  preis(): Promise<string>;
  kaufen(): Promise<KaufErgebnis>;
  /**
   * Stille Prüfung beim Start: liest nur die vorhandenen Berechtigungen, ohne Anmeldung.
   * (Auf iOS öffnet `restorePurchases` = AppStore.sync() ein Apple-ID-Fenster – das darf nur auf Knopfdruck passieren.)
   */
  pruefen(): Promise<boolean>;
  /** Fragt den Store nach früheren Käufen (nur auf Knopfdruck im Elternbereich). True, wenn das Paket gekauft ist. */
  wiederherstellen(): Promise<boolean>;
  /**
   * Meldet sich, wenn der Store von sich aus einen Kauf nachreicht: Freigabe einer Kaufanfrage durch die Eltern
   * („Ask to Buy“) oder Kauf auf einem anderen Gerät, während die App läuft. Nur iOS schickt solche Nachrichten.
   */
  beobachten(gekauft: () => void): Promise<void>;
  /** Meldung des Stores beim letzten fehlgeschlagenen Kauf (für den Elternbereich, hilft bei der Fehlersuche). */
  letzterFehler?: string;
}

/** Testkauf für die Entwicklung im Browser. Darf nie in einer Store-Version aktiv sein. */
export function testKauf(): KaufService {
  return {
    art: 'test',
    preis: async () => `${PREIS_ANZEIGE} (Testkauf)`,
    kaufen: async () => 'gekauft',
    pruefen: async () => false,
    wiederherstellen: async () => false,
    beobachten: async () => undefined,
  };
}

export function keinKauf(): KaufService {
  return {
    art: 'keiner',
    preis: async () => PREIS_ANZEIGE,
    kaufen: async () => 'nichtVerfuegbar',
    pruefen: async () => false,
    wiederherstellen: async () => false,
    beobachten: async () => undefined,
  };
}

/** Das Nötigste aus dem Plugin – so bleibt der Store-Kauf ohne Gerät testbar. */
export interface StoreTransaktion {
  productIdentifier: string;
  /** Android: "1" = gekauft, "2" = ausstehend (z. B. Barzahlung im Laden). */
  purchaseState?: string;
  /** Android: Kennung des Kaufs und ob er bei Google bestätigt ist. */
  purchaseToken?: string;
  isAcknowledged?: boolean;
}
export interface StorePlugin {
  isBillingSupported(): Promise<{ isBillingSupported: boolean }>;
  getProducts(o: { productIdentifiers: string[] }): Promise<{ products: { identifier: string; priceString: string }[] }>;
  purchaseProduct(o: { productIdentifier: string }): Promise<StoreTransaktion>;
  restorePurchases(): Promise<void>;
  getPurchases(o?: { onlyCurrentEntitlements?: boolean }): Promise<{ purchases: StoreTransaktion[] }>;
  acknowledgePurchase?(o: { purchaseToken: string }): Promise<void>;
  addListener?(name: 'transactionUpdated', f: (t: StoreTransaktion) => void): Promise<unknown>;
}

const istPaket = (t: StoreTransaktion, android: boolean): boolean =>
  t.productIdentifier === PRODUKT_ID && (!android || t.purchaseState === undefined || t.purchaseState === '1' || t.purchaseState === 'PURCHASED');

export function storeKauf(plugin: StorePlugin, android: boolean): KaufService {
  const bereit = async (): Promise<boolean> => {
    try {
      return (await plugin.isBillingSupported()).isBillingSupported;
    } catch {
      return false;
    }
  };
  const dienst: KaufService = {
    art: 'store',
    async preis() {
      try {
        const { products } = await plugin.getProducts({ productIdentifiers: [PRODUKT_ID] });
        return products.find((p) => p.identifier === PRODUKT_ID)?.priceString ?? PREIS_ANZEIGE;
      } catch {
        return PREIS_ANZEIGE;
      }
    },
    async kaufen() {
      if (!(await bereit())) return 'nichtVerfuegbar';
      dienst.letzterFehler = undefined;
      try {
        const t = await plugin.purchaseProduct({ productIdentifier: PRODUKT_ID });
        if (android && (t.purchaseState === '2' || t.purchaseState === 'PENDING')) return 'ausstehend';
        return istPaket(t, android) ? 'gekauft' : 'fehler';
      } catch (e) {
        const text = e instanceof Error ? e.message : String(e);
        if (/cancel/i.test(text)) return 'abgebrochen';
        // iOS: Kaufanfrage an die Eltern oder Bestätigung bei der Bank steht noch aus (kein Fehler)
        if (/pending/i.test(text)) return 'ausstehend';
        dienst.letzterFehler = text.slice(0, 200);
        // Produkt im Store (noch) nicht angelegt oder nicht freigegeben
        if (/not.?found|cannot find product|no product|invalid product|unavailable|nicht gefunden/i.test(text)) return 'nichtGefunden';
        // Schon gekauft (z. B. auf einem anderen Gerät): dann gilt es als Kauf.
        if (/already|owned/i.test(text)) return (await this.pruefen()) || (await this.wiederherstellen()) ? 'gekauft' : 'fehler';
        return 'fehler';
      }
    },
    async pruefen() {
      if (!(await bereit())) return false;
      try {
        const { purchases } = await plugin.getPurchases({ onlyCurrentEntitlements: true });
        const pakete = purchases.filter((t) => istPaket(t, android));
        // Android: Kommt eine Zahlung erst später an (z. B. bar im Laden), muss die App den Kauf selbst bestätigen –
        // sonst erstattet Google ihn nach drei Tagen
        if (android)
          for (const t of pakete)
            if (t.isAcknowledged === false && t.purchaseToken) await plugin.acknowledgePurchase?.({ purchaseToken: t.purchaseToken }).catch(() => undefined);
        return pakete.length > 0;
      } catch {
        return false;
      }
    },
    async wiederherstellen() {
      if (!(await bereit())) return false;
      try {
        await plugin.restorePurchases().catch(() => undefined);
        const { purchases } = await plugin.getPurchases({ onlyCurrentEntitlements: true });
        return purchases.some((t) => istPaket(t, android));
      } catch {
        return false;
      }
    },
    async beobachten(gekauft) {
      if (android || !plugin.addListener) return;
      try {
        await plugin.addListener('transactionUpdated', (t) => {
          if (t.productIdentifier !== PRODUKT_ID) return;
          // Die Nachricht kommt auch bei einer Erstattung: Es zählt nur, was der Store jetzt als gekauft führt
          void dienst.pruefen().then((ja) => {
            if (ja) gekauft();
          });
        });
      } catch {
        /* ohne Nachrichten: Der nächste Start prüft wieder */
      }
    },
  };
  return dienst;
}

export async function erstelleKauf(): Promise<KaufService> {
  // Nur die Test-APK aus GitHub wird mit VITE_TESTKAUF=1 gebaut: dort lässt sich das Paket zum Ausprobieren freischalten.
  if (import.meta.env.VITE_TESTKAUF === '1') return testKauf();
  if (Capacitor.isNativePlatform()) {
    try {
      const { NativePurchases } = await import('@capgo/native-purchases');
      return storeKauf(NativePurchases as unknown as StorePlugin, Capacitor.getPlatform() === 'android');
    } catch {
      return keinKauf();
    }
  }
  return import.meta.env.DEV ? testKauf() : keinKauf();
}
