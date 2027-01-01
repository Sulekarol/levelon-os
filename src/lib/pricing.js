// Cennik kalkulatora i samo liczenie wyceny.
// Administrator ustawia na ekranie „Cennik” rodzaje (tabela `rodzaje`), marżę i pozostałe stawki
// (tabela `cennik`). Tu są tylko wartości startowe tych stawek i reguły liczenia.

export const GROUPS = [
  { key: 'konstrukcja', title: 'Rodzaje konstrukcji', unit: 'zł/stopień', add: 'Dodaj rodzaj konstrukcji', example: 'np. Konstrukcja wspornikowa' },
  { key: 'stopnie', title: 'Stopnie drewniane', unit: 'zł/stopień', add: 'Dodaj rodzaj stopni', example: 'np. Buk' },
  { key: 'balustrada', title: 'Balustrady', unit: 'zł/mb', add: 'Dodaj rodzaj balustrady', example: 'np. Balustrada z płaskownika' },
];

// price = procent ceny konstrukcji (bez niego 100%), text = punkt w wiadomości dla klienta
export const COATING_TYPES = [
  { key: 'proszkowe_standard', label: 'Malowanie proszkowe (RAL standard)', text: 'Malowanie proszkowe w kolorze z palety RAL.' },
  { key: 'proszkowe_struktura', label: 'Malowanie proszkowe (struktura/mat)', price: 108, text: 'Malowanie proszkowe ze strukturą, matowe.' },
  { key: 'surowa', label: 'Stal surowa (bez malowania)', price: 90, text: 'Stal surowa, bez malowania.' },
];

export const PRICE_GROUPS = [
  {
    title: 'Marża',
    note: 'Od niej zaczyna każda nowa wycena u wszystkich użytkowników.',
    top: true, // na samej górze Cennika
    items: [{ key: 'marza.domyslna', label: 'Domyślna marża', unit: '%', value: 0 }],
  },
  {
    title: 'Stopnie zabiegowe',
    items: [
      { key: 'zabieg.konstrukcja', label: 'Dopłata do konstrukcji', unit: 'zł/stopień', value: 120 },
      { key: 'zabieg.stopnie', label: 'Dopłata do stopnia drewnianego', unit: 'zł/stopień', value: 150 },
    ],
  },
  {
    title: 'Malowanie',
    note: 'Procent ceny konstrukcji. Standardowe malowanie to 100%.',
    items: COATING_TYPES.filter((c) => 'price' in c).map((c) => ({
      key: `malowanie.${c.key}`,
      label: c.label,
      unit: '%',
      value: c.price,
    })),
  },
  {
    title: 'Montaż i dojazd',
    items: [
      { key: 'montaz.stala', label: 'Montaż, kwota stała', unit: 'zł', value: 2200 },
      { key: 'montaz.stopien', label: 'Montaż, za każdy stopień', unit: 'zł/stopień', value: 90 },
      { key: 'dojazd.km', label: 'Dojazd, liczony w obie strony', unit: 'zł/km', value: 4 },
    ],
  },
  {
    title: 'Oświetlenie LED',
    note: 'Dopóki obie stawki to 0, LED nie da się zaznaczyć w Kalkulatorze.',
    items: [
      { key: 'led.stala', label: 'LED, kwota stała', unit: 'zł', value: 0 },
      { key: 'led.stopien', label: 'LED, za każdy stopień', unit: 'zł/stopień', value: 0 },
    ],
  },
];

export const DEFAULT_PRICES = Object.fromEntries(
  PRICE_GROUPS.flatMap((group) => group.items.map((item) => [item.key, item.value]))
);

// "4,5" i "4.5" -> 4.5; puste, ujemne i nie-liczby -> null
export function parsePrice(text) {
  const clean = String(text ?? '').replace(/\s/g, '').replace(',', '.');
  return /^(\d+(\.\d*)?|\.\d+)$/.test(clean) ? Number(clean) : null;
}

// wartości z bazy nadpisują startowe; nieznane klucze i błędne wartości są pomijane
export function mergePrices(rows) {
  const prices = { ...DEFAULT_PRICES };
  for (const { klucz, wartosc } of rows) {
    const value = parsePrice(wartosc);
    if (Object.hasOwn(prices, klucz) && value !== null) prices[klucz] = value;
  }
  return prices;
}

// wiersze tabeli `rodzaje` pogrupowane i w kolejności wyświetlania
export function groupTypes(rows) {
  const types = Object.fromEntries(GROUPS.map((group) => [group.key, []]));
  const sorted = [...rows].sort((a, b) => a.kolejnosc - b.kolejnosc || a.nazwa.localeCompare(b.nazwa, 'pl'));
  for (const row of sorted) types[row.grupa]?.push({ ...row, stawka: Number(row.stawka) });
  return types;
}

const amount = (value) => Math.max(0, Number(value) || 0);

// structure, wood i balustrade to pozycje z `rodzaje` (null = bez stopni / bez balustrady)
export function calculateQuote(params, prices) {
  const { structure, wood, balustrade, includeAssembly, vatRate } = params;
  const steps = Math.max(1, Number(params.stepsCount) || 0);
  const winders = Math.min(steps, amount(params.windersCount));
  const km = amount(params.distanceKm);
  const margin = amount(params.marginPct);
  const coating = COATING_TYPES.find((c) => c.key === params.coatingKey) || COATING_TYPES[0];
  const coatingPct = 'price' in coating ? prices[`malowanie.${coating.key}`] : 100;

  const meters = balustrade ? amount(params.balustradeMeters) : 0;
  // balustrada na piętrze: „od” i opcjonalnie „do”, gdy długość wyjdzie dopiero na pomiarach
  const upperA = balustrade ? amount(params.upperFrom) : 0;
  const upperB = balustrade ? amount(params.upperTo) : 0;
  const upperFrom = upperA || upperB;
  const upperTo = Math.max(upperFrom, upperB);
  const led = Boolean(params.led);

  const rawStructureCost =
    ((steps * (structure?.stawka ?? 0) + winders * prices['zabieg.konstrukcja']) * coatingPct) / 100;
  const woodCost = wood ? steps * wood.stawka + winders * prices['zabieg.stopnie'] : 0;
  const balustradeCost = meters * (balustrade?.stawka ?? 0);
  const upperCost = upperFrom * (balustrade?.stawka ?? 0);
  const ledCost = led ? prices['led.stala'] + steps * prices['led.stopien'] : 0;
  const assemblyCost = includeAssembly ? prices['montaz.stala'] + steps * prices['montaz.stopien'] : 0;
  const transportCost = includeAssembly ? km * 2 * prices['dojazd.km'] : 0;

  const baseCost =
    rawStructureCost + woodCost + balustradeCost + upperCost + ledCost + assemblyCost + transportCost;
  // bez marży cena to dokładnie suma: zaokrąglenie do 50 zł mogłoby zejść poniżej niej
  const netTotal =
    margin > 0 ? Math.round((baseCost * (1 + margin / 100)) / 50) * 50 : Math.round(baseCost);
  const profitNet = margin > 0 ? netTotal - baseCost : 0;

  // pozycje dla klienta: marża rozłożona proporcjonalnie, montaż i dojazd w cenie konstrukcji
  const factor = baseCost > 0 ? netTotal / baseCost : 1;
  const unit = margin > 0 ? 10 : 1;
  const client = (value) => Math.round((value * factor) / unit) * unit;
  const perMeter = balustrade ? client(balustrade.stawka) : 0;
  const split = {
    wood: client(woodCost),
    led: client(ledCost),
    perMeter,
    stairs: Math.round(meters * perMeter),
    upper: Math.round(upperFrom * perMeter),
    upperTo: Math.round(upperTo * perMeter),
  };
  split.structure = netTotal - split.wood - split.led - split.stairs - split.upper;

  const netTotalTo = netTotal + split.upperTo - split.upper;
  const gross = (net) => Math.round(net * (1 + vatRate / 100));

  return {
    steps,
    winders,
    meters,
    upperFrom,
    upperTo,
    structure,
    wood,
    balustrade,
    coating,
    led,
    includeAssembly,
    rawStructureCost,
    woodCost,
    balustradeCost,
    upperCost,
    ledCost,
    assemblyCost,
    transportCost,
    baseCost,
    profitNet,
    netTotal,
    netTotalTo,
    grossTotal: gross(netTotal),
    grossTotalTo: gross(netTotalTo),
    split,
  };
}
