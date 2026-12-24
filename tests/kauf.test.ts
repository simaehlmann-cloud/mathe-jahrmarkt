import { describe, expect, it, vi } from 'vitest';
import { PRODUKT_ID, PREIS_ANZEIGE, storeKauf, type StorePlugin, type StoreTransaktion } from '../src/services/kauf';

function plugin(teil: Partial<StorePlugin> = {}, kaeufe: StoreTransaktion[] = []): StorePlugin {
  return {
    isBillingSupported: async () => ({ isBillingSupported: true }),
    getProducts: async () => ({ products: [{ identifier: PRODUKT_ID, priceString: '4,49 €' }] }),
    purchaseProduct: async () => ({ productIdentifier: PRODUKT_ID, purchaseState: '1' }),
    restorePurchases: async () => undefined,
    getPurchases: async () => ({ purchases: kaeufe }),
    ...teil,
  };
}

describe('Store-Kauf', () => {
  it('prüft beim Start still, ohne restorePurchases (kein Apple-ID-Fenster)', async () => {
    const wieder = vi.fn(async () => undefined);
    expect(await storeKauf(plugin({ restorePurchases: wieder }, [{ productIdentifier: PRODUKT_ID, purchaseState: '1' }]), false).pruefen()).toBe(true);
    expect(await storeKauf(plugin({ restorePurchases: wieder }, []), false).pruefen()).toBe(false);
    expect(wieder).not.toHaveBeenCalled();
  });
  it('zeigt den Preis aus dem Store, sonst den geplanten', async () => {
    expect(await storeKauf(plugin(), true).preis()).toBe('4,49 €');
    expect(await storeKauf(plugin({ getProducts: async () => { throw new Error('offline'); } }), true).preis()).toBe(PREIS_ANZEIGE);
  });
  it('kauft, erkennt Abbruch, ausstehende Zahlung und fehlende Abrechnung', async () => {
    expect(await storeKauf(plugin(), true).kaufen()).toBe('gekauft');
    expect(await storeKauf(plugin({ purchaseProduct: async () => ({ productIdentifier: PRODUKT_ID }) }), false).kaufen()).toBe('gekauft');
    expect(await storeKauf(plugin({ purchaseProduct: async () => { throw new Error('User cancelled the purchase'); } }), true).kaufen()).toBe('abgebrochen');
    expect(await storeKauf(plugin({ purchaseProduct: async () => ({ productIdentifier: PRODUKT_ID, purchaseState: '2' }) }), true).kaufen()).toBe('ausstehend');
    expect(await storeKauf(plugin({ isBillingSupported: async () => ({ isBillingSupported: false }) }), true).kaufen()).toBe('nichtVerfuegbar');
    const netz = storeKauf(plugin({ purchaseProduct: async () => { throw new Error('Netzwerk'); } }), true);
    expect(await netz.kaufen()).toBe('fehler');
    expect(netz.letzterFehler).toBe('Netzwerk');
    expect(await storeKauf(plugin({ purchaseProduct: async () => { throw new Error('Product not found'); } }), false).kaufen()).toBe('nichtGefunden');
    expect(await storeKauf(plugin({ purchaseProduct: async () => { throw new Error('Cannot find product for id x'); } }), false).kaufen()).toBe('nichtGefunden');
  });
  it('Android: bestätigt eine nachträglich angekommene Zahlung bei Google, sonst nichts', async () => {
    const bestaetige = vi.fn(async () => undefined);
    const mit = (x: Partial<StoreTransaktion>, android = true) => storeKauf(plugin({ acknowledgePurchase: bestaetige }, [{ productIdentifier: PRODUKT_ID, purchaseState: '1', purchaseToken: 'tok', ...x }]), android).pruefen();
    expect(await mit({ isAcknowledged: false })).toBe(true);
    expect(bestaetige).toHaveBeenCalledExactlyOnceWith({ purchaseToken: 'tok' });
    bestaetige.mockClear();
    expect(await mit({ isAcknowledged: true })).toBe(true); // schon bestätigt
    expect(await mit({ isAcknowledged: false, purchaseState: '2' })).toBe(false); // noch nicht bezahlt
    expect(await mit({ isAcknowledged: false }, false)).toBe(true); // iPhone: macht der App Store
    expect(bestaetige).not.toHaveBeenCalled();
    // Kein Netz beim Bestätigen: Das Paket bleibt frei, der nächste Start versucht es wieder
    bestaetige.mockRejectedValueOnce(new Error('offline'));
    expect(await mit({ isAcknowledged: false })).toBe(true);
  });
  it('Kaufanfrage auf dem iPhone („Ask to Buy“) ist kein Fehler', async () => {
    const k = storeKauf(plugin({ purchaseProduct: async () => { throw new Error('Transaction pending'); } }), false);
    expect(await k.kaufen()).toBe('ausstehend');
    expect(k.letzterFehler).toBeUndefined();
  });
  it('schaltet frei, sobald der Store den Kauf nachreicht – nicht bei anderen Käufen oder Erstattung', async () => {
    let melde: (t: StoreTransaktion) => void = () => undefined;
    const kaeufe: StoreTransaktion[] = [];
    const wieder = vi.fn(async () => undefined);
    const p = plugin({ restorePurchases: wieder, addListener: async (_n, f) => void (melde = f) }, kaeufe);
    const frei = vi.fn();
    await storeKauf(p, false).beobachten(frei);
    const warte = () => new Promise((r) => setTimeout(r, 5));
    melde({ productIdentifier: PRODUKT_ID }); // Erstattung: Nachricht kommt, aber nichts mehr gekauft
    await warte();
    kaeufe.push({ productIdentifier: PRODUKT_ID });
    melde({ productIdentifier: 'anderes' });
    await warte();
    expect(frei).not.toHaveBeenCalled();
    melde({ productIdentifier: PRODUKT_ID });
    await warte();
    expect(frei).toHaveBeenCalledTimes(1);
    expect(wieder).not.toHaveBeenCalled(); // nie das Apple-ID-Fenster öffnen
  });
  it('beobachten ohne Plugin-Ereignisse oder mit Fehler stört nicht', async () => {
    await storeKauf(plugin(), false).beobachten(() => undefined);
    await storeKauf(plugin({ addListener: async () => { throw new Error('x'); } }), false).beobachten(() => undefined);
  });
  it('„schon gekauft“ wird über die Wiederherstellung freigeschaltet', async () => {
    const p = plugin({ purchaseProduct: async () => { throw new Error('Item already owned'); } }, [{ productIdentifier: PRODUKT_ID, purchaseState: '1' }]);
    expect(await storeKauf(p, true).kaufen()).toBe('gekauft');
  });
  it('stellt nur das Paket und nur bezahlte Käufe wieder her', async () => {
    const wieder = vi.fn(async () => undefined);
    expect(await storeKauf(plugin({ restorePurchases: wieder }, [{ productIdentifier: PRODUKT_ID, purchaseState: '1' }]), true).wiederherstellen()).toBe(true);
    expect(wieder).toHaveBeenCalled();
    expect(await storeKauf(plugin({}, [{ productIdentifier: PRODUKT_ID, purchaseState: '2' }]), true).wiederherstellen()).toBe(false);
    expect(await storeKauf(plugin({}, [{ productIdentifier: 'anderes' }]), false).wiederherstellen()).toBe(false);
    expect(await storeKauf(plugin({ getPurchases: async () => { throw new Error('x'); } }), false).wiederherstellen()).toBe(false);
  });
});
