export const PERIODS = [
  { key: 'month', label: 'Miesiąc', months: 1 },
  { key: 'quarter', label: 'Kwartał', months: 3 },
  { key: 'half', label: 'Półrocze', months: 6 },
  { key: 'year', label: 'Rok', months: 12 },
];

// kolory sprawdzone pod kątem daltonizmu na ciemnym tle
export const SERIES = {
  revenue: { label: 'Przychód', color: '#b58743' },
  costs: { label: 'Koszty', color: '#338ced' },
};

// wartości muszą zgadzać się z ograniczeniem w tabeli `koszty`
export const COST_CATEGORIES = [
  { value: 'stal', label: 'Stal' },
  { value: 'drewno', label: 'Drewno' },
  { value: 'malowanie', label: 'Malowanie' },
  { value: 'transport', label: 'Transport i paliwo' },
  { value: 'robocizna', label: 'Robocizna' },
  { value: 'narzedzia', label: 'Narzędzia' },
  { value: 'oplaty_stale', label: 'Opłaty stałe' },
  { value: 'podatki', label: 'Podatki i ZUS' },
  { value: 'inne', label: 'Inne' },
];

export function categoryLabel(value) {
  return COST_CATEGORIES.find((c) => c.value === value)?.label || value;
}

const monthsOf = (periodKey) => PERIODS.find((p) => p.key === periodKey).months;

export function isInRange(date, { start, end }) {
  return date >= start && date < end;
}

// okres zawierający podaną datę; `end` to pierwszy dzień po okresie
export function periodRange(periodKey, date) {
  const months = monthsOf(periodKey);
  const first = Math.floor(date.getMonth() / months) * months;
  return {
    start: new Date(date.getFullYear(), first, 1),
    end: new Date(date.getFullYear(), first + months, 1),
  };
}

export function shiftPeriod(periodKey, date, step, today = new Date()) {
  const { start } = periodRange(periodKey, date);
  const next = new Date(start.getFullYear(), start.getMonth() + step * monthsOf(periodKey), 1);
  // po powrocie do bieżącego okresu trzymamy się dzisiejszej daty
  return isInRange(today, periodRange(periodKey, next)) ? today : next;
}

export function periodLabel(periodKey, start) {
  const year = start.getFullYear();
  if (periodKey === 'month') {
    return start.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
  }
  if (periodKey === 'quarter') return `${['I', 'II', 'III', 'IV'][start.getMonth() / 3]} kwartał ${year}`;
  if (periodKey === 'half') return `${start.getMonth() === 0 ? 'I' : 'II'} półrocze ${year}`;
  return `Rok ${year}`;
}

// daty bez godziny liczymy w czasie lokalnym (toISOString potrafi przesunąć dzień)
export function toDay(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromDay(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatMoney(value) {
  const digits = Math.round(value * 100) % 100 === 0 ? 0 : 2;
  const number = value.toLocaleString('pl-PL', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: 'always',
  });
  return `${number}\u00a0zł`;
}

// przyjmuje „1 250,50” i „1250.50”
export function parseAmount(text) {
  const n = Number(String(text).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0.01 ? Math.round(n * 100) / 100 : null;
}

// stawki VAT do przeliczania netto ↔ brutto
export const VAT_RATES = [23, 8, 5, 0];

// liczymy w groszach, wynik w złotych
export function grossFromNet(net, vat) {
  return Math.round((Math.round(net * 100) * (100 + vat)) / 100) / 100;
}

export function netFromGross(gross, vat) {
  return Math.round((Math.round(gross * 100) * 100) / (100 + vat)) / 100;
}

// tekst do pola kwoty: „1250,50”, a pełne złote bez groszy
export function amountText(value) {
  return value.toFixed(2).replace('.', ',').replace(/,00$/, '');
}

export const EMPTY_AMOUNT = { net: '', gross: '', vat: 23, source: 'net' };

// drugą kwotę przeliczamy z tej, którą wpisano
export function changeAmount(value, patch) {
  const next = { ...value, ...patch };
  const typed = parseAmount(next.source === 'gross' ? next.gross : next.net);
  if (next.source === 'gross') next.net = typed ? amountText(netFromGross(typed, next.vat)) : '';
  else next.gross = typed ? amountText(grossFromNet(typed, next.vat)) : '';
  return next;
}

// kolumny tabeli `koszty`, albo null gdy nie wpisano poprawnej kwoty
export function amountsOf(value) {
  const net = parseAmount(value.net);
  const gross = parseAmount(value.gross);
  return net && gross ? { amount_net: net, amount_gross: Math.max(net, gross) } : null;
}

// starsze wpisy nie mają brutto — liczą się wtedy jak netto
export const grossOf = (cost) => Number(cost.amount_gross ?? cost.amount_net) || 0;

export function sumCosts(items) {
  let net = 0;
  let gross = 0;
  for (const c of items) {
    net += Math.round((Number(c.amount_net) || 0) * 100);
    gross += Math.round(grossOf(c) * 100);
  }
  return { net: net / 100, gross: gross / 100 };
}

export function niceScale(max) {
  if (max <= 0) return { max: 1000, ticks: [0, 500, 1000] };
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw);
  const count = Math.ceil(max / step);
  return { max: count * step, ticks: Array.from({ length: count + 1 }, (_, i) => i * step) };
}

// Przychód = kwoty netto zaakceptowanych wycen (wg daty akceptacji), koszty = tabela `koszty`.
// Sumujemy w groszach, żeby nie zbierać błędów zaokrągleń.
export function summarize(orders, costs, range) {
  const grosze = (v) => Math.round((Number(v) || 0) * 100);

  const months = [];
  for (let d = range.start; d < range.end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    months.push({ date: d, revenue: 0, costs: 0 });
  }
  const monthOf = (date) =>
    months[(date.getFullYear() - range.start.getFullYear()) * 12 + date.getMonth() - range.start.getMonth()];

  const sales = orders
    .filter((o) => o.quote_status === 'zaakceptowana')
    .map((order) => ({
      order,
      date: new Date(order.quote_accepted_at || order.created_at),
      amount: Number(order.quote_amount_net) || 0,
    }))
    .filter((s) => isInRange(s.date, range))
    .sort((a, b) => b.date - a.date);
  for (const s of sales) monthOf(s.date).revenue += grosze(s.amount);

  const costItems = costs.filter((c) => isInRange(fromDay(c.cost_date), range));
  const byCategory = {};
  for (const c of costItems) {
    monthOf(fromDay(c.cost_date)).costs += grosze(c.amount_net);
    byCategory[c.category] = (byCategory[c.category] || 0) + grosze(c.amount_net);
  }

  const revenue = months.reduce((sum, m) => sum + m.revenue, 0);
  const costTotal = months.reduce((sum, m) => sum + m.costs, 0);

  return {
    revenue: revenue / 100,
    costs: costTotal / 100,
    costsGross: sumCosts(costItems).gross,
    profit: (revenue - costTotal) / 100,
    margin: revenue > 0 ? (revenue - costTotal) / revenue : null,
    months: months.map((m) => ({
      date: m.date,
      revenue: m.revenue / 100,
      costs: m.costs / 100,
      profit: (m.revenue - m.costs) / 100,
    })),
    categories: Object.entries(byCategory)
      .sort((a, b) => b[1] - a[1])
      .map(([category, value]) => ({ category, amount: value / 100, share: value / costTotal })),
    sales,
    costItems,
    salesWithoutAmount: sales.filter((s) => !s.amount).length,
  };
}
