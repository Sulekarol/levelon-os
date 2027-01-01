// Cennik kalkulatora i samo liczenie wyceny.
// Stawki ustawiają wspólnicy na ekranie „Cennik” (tabela `cennik`); tu są tylko wartości startowe.

export const STRUCTURE_TYPES = [
  { key: 'belka_centralna', label: 'Belka centralna', price: 420 },
  { key: 'blacha_policzkowa', label: 'Blacha policzkowa (policzki)', price: 520 },
  { key: 'zygzak', label: 'Konstrukcja zygzak', price: 610 },
];

export const WOOD_TYPES = [
  { key: 'brak', label: 'Bez stopni (sama konstrukcja)' },
  { key: 'jesion', label: 'Jesion', price: 360 },
  { key: 'dab_rustykalny', label: 'Dąb rustykalny', price: 420 },
  { key: 'dab_aa', label: 'Dąb klasa AA', price: 510 },
];

export const BALUSTRADE_TYPES = [
  { key: 'brak', label: 'Brak balustrady' },
  { key: 'pionowe', label: 'Balustrada pionowa (pręty/profile)', price: 650 },
  { key: 'poziome', label: 'Balustrada pozioma (linki/profile)', price: 580 },
  { key: 'szklo', label: 'Balustrada całoszklana', price: 1150 },
];

// tu `price` to procent ceny konstrukcji (bez niego 100%)
export const COATING_TYPES = [
  { key: 'proszkowe_standard', label: 'Malowanie proszkowe (RAL standard)' },
  { key: 'proszkowe_struktura', label: 'Malowanie proszkowe (struktura/mat)', price: 108 },
  { key: 'surowa', label: 'Stal surowa (bez malowania)', price: 90 },
];

const priced = (group, options, unit) =>
  options
    .filter((o) => 'price' in o)
    .map((o) => ({ key: `${group}.${o.key}`, label: o.label, unit, value: o.price }));

export const PRICE_GROUPS = [
  {
    title: 'Konstrukcja stalowa',
    items: [
      ...priced('konstrukcja', STRUCTURE_TYPES, 'zł/stopień'),
      { key: 'zabieg.konstrukcja', label: 'Dopłata za stopień zabiegowy', unit: 'zł/stopień', value: 120 },
    ],
  },
  {
    title: 'Stopnie drewniane',
    items: [
      ...priced('stopnie', WOOD_TYPES, 'zł/stopień'),
      { key: 'zabieg.stopnie', label: 'Dopłata za stopień zabiegowy', unit: 'zł/stopień', value: 150 },
    ],
  },
  { title: 'Balustrada', items: priced('balustrada', BALUSTRADE_TYPES, 'zł/mb') },
  {
    title: 'Malowanie',
    note: 'Procent ceny konstrukcji. Standardowe malowanie to 100%.',
    items: priced('malowanie', COATING_TYPES, '%'),
  },
  {
    title: 'Montaż i dojazd',
    items: [
      { key: 'montaz.stala', label: 'Montaż, kwota stała', unit: 'zł', value: 2200 },
      { key: 'montaz.stopien', label: 'Montaż, za każdy stopień', unit: 'zł/stopień', value: 90 },
      { key: 'dojazd.km', label: 'Dojazd, liczony w obie strony', unit: 'zł/km', value: 4 },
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

const pick = (options, key) => options.find((o) => o.key === key) || options[0];

export function calculateQuote(params, prices) {
  const steps = Math.max(1, Number(params.stepsCount) || 0);
  const winders = Math.max(0, Math.min(steps, Number(params.windersCount) || 0));
  const meters = Math.max(0, Number(params.balustradeMeters) || 0);
  const km = Math.max(0, Number(params.distanceKm) || 0);
  const margin = Math.max(0, Number(params.marginPct) || 0);

  const structure = pick(STRUCTURE_TYPES, params.structureKey);
  const wood = pick(WOOD_TYPES, params.woodKey);
  const balustrade = pick(BALUSTRADE_TYPES, params.balustradeKey);
  const coating = pick(COATING_TYPES, params.coatingKey);
  const rate = (group, option, none) => ('price' in option ? prices[`${group}.${option.key}`] : none);

  const rawStructureCost =
    ((steps * rate('konstrukcja', structure, 0) + winders * prices['zabieg.konstrukcja']) *
      rate('malowanie', coating, 100)) /
    100;
  const woodCost =
    steps * rate('stopnie', wood, 0) + winders * ('price' in wood ? prices['zabieg.stopnie'] : 0);
  const balustradeCost = meters * rate('balustrada', balustrade, 0);

  const assemblyCost = params.includeAssembly ? prices['montaz.stala'] + steps * prices['montaz.stopien'] : 0;
  const transportCost = params.includeAssembly ? km * 2 * prices['dojazd.km'] : 0;

  const baseCost = rawStructureCost + woodCost + balustradeCost + assemblyCost + transportCost;
  // bez marży cena to dokładnie suma: zaokrąglenie do 50 zł mogłoby zejść poniżej niej
  const netTotal =
    margin > 0 ? Math.round((baseCost * (1 + margin / 100)) / 50) * 50 : Math.round(baseCost);
  const profitNet = margin > 0 ? netTotal - baseCost : 0;
  const grossTotal = Math.round(netTotal * (1 + params.vatRate / 100));

  return {
    rawStructureCost,
    woodCost,
    balustradeCost,
    assemblyCost,
    transportCost,
    baseCost,
    profitNet,
    netTotal,
    grossTotal,
    structureLabel: structure.label,
    woodLabel: wood.label,
    balustradeLabel: balustrade.label,
    coatingLabel: coating.label,
  };
}
