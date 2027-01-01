import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { FinanceChart } from './FinanceChart';
import {
  COST_CATEGORIES,
  PERIODS,
  SERIES,
  categoryLabel,
  formatMoney,
  fromDay,
  isInRange,
  parseAmount,
  periodLabel,
  periodRange,
  shiftPeriod,
  summarize,
  toDay,
} from '../lib/finance';

const CARD = 'rounded-xl border border-zinc-800 bg-zinc-900/70 p-4';
const INPUT = 'mt-1 block w-full min-w-0 h-10 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-sm text-zinc-100';
const PAGE = 1000;

// baza oddaje najwyżej 1000 wierszy na zapytanie, więc dobieramy stronami
async function fetchCosts(from, to) {
  const all = [];
  for (let page = 0; ; page += 1) {
    const { data, error } = await supabase
      .from('koszty')
      .select('*')
      .gte('cost_date', from)
      .lt('cost_date', to)
      .order('cost_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) return { data: null, error };
    all.push(...data);
    if (data.length < PAGE) return { data: all, error: null };
  }
}

export function FinanceView({ orders, canEditQuote, onOpenOrder, onToast }) {
  const [periodKey, setPeriodKey] = useState('month');
  const [anchor, setAnchor] = useState(() => new Date());
  const range = useMemo(() => periodRange(periodKey, anchor), [periodKey, anchor]);
  const from = toDay(range.start);
  const to = toDay(range.end);

  const [version, setVersion] = useState(0);
  const requestKey = `${from}|${to}|${version}`;
  const [loaded, setLoaded] = useState({ key: '', costs: [], error: '' });
  useEffect(() => {
    let active = true;
    fetchCosts(from, to).then(({ data, error }) => {
      if (active) setLoaded({ key: requestKey, costs: data || [], error: error?.message || '' });
    });
    return () => {
      active = false;
    };
  }, [from, to, requestKey]);
  const loading = loaded.key !== requestKey;

  const data = useMemo(() => summarize(orders, loaded.costs, range), [orders, loaded.costs, range]);
  const ordersById = useMemo(() => Object.fromEntries(orders.map((o) => [o.id, o])), [orders]);

  const [form, setForm] = useState(null); // null = formularz zwinięty
  const [saving, setSaving] = useState(false);

  function toggleForm() {
    if (form) return setForm(null);
    const today = new Date();
    // przy starszym okresie podpowiadamy jego ostatni dzień
    const date = isInRange(today, range) ? today : new Date(range.end.getFullYear(), range.end.getMonth(), 0);
    setForm({ amount: '', date: toDay(date), category: 'stal', description: '', orderId: '' });
  }

  async function addCost(e) {
    e.preventDefault();
    const amount = parseAmount(form.amount);
    if (!amount) return onToast('Wpisz kwotę większą od zera.');
    setSaving(true);
    const { error } = await supabase.from('koszty').insert({
      amount_net: amount,
      cost_date: form.date,
      category: form.category,
      description: form.description.trim(),
      zamowienie_id: form.orderId || null,
    });
    setSaving(false);
    if (error) return onToast(`Błąd zapisu kosztu: ${error.message}`);
    setForm(null);
    setAnchor(fromDay(form.date)); // pokaż okres, do którego trafił koszt
    setVersion((v) => v + 1);
    onToast('Zapisano koszt.');
  }

  async function deleteCost(cost) {
    const question = `Usunąć koszt ${formatMoney(Number(cost.amount_net))} (${categoryLabel(cost.category)})?`;
    if (!window.confirm(question)) return;
    const { data: removed, error } = await supabase.from('koszty').delete().eq('id', cost.id).select('id');
    if (error) return onToast(`Błąd usuwania: ${error.message}`);
    if (!removed?.length) return onToast('Nie usunięto — baza nie daje takiego uprawnienia.');
    setVersion((v) => v + 1);
    onToast('Usunięto koszt.');
  }

  const field = (name) => ({
    value: form[name],
    onChange: (e) => setForm({ ...form, [name]: e.target.value }),
    className: INPUT,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="grid grid-cols-4 gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-1 text-xs sm:w-96">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={periodKey === p.key}
              onClick={() => setPeriodKey(p.key)}
              className={`rounded-lg py-2 font-medium ${
                periodKey === p.key ? 'bg-brand-500 text-zinc-950 font-semibold' : 'text-zinc-300'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Poprzedni okres"
            onClick={() => setAnchor(shiftPeriod(periodKey, anchor, -1))}
            className="rounded-lg border border-zinc-800 p-2 text-zinc-300 hover:bg-zinc-900"
          >
            <ChevronLeft size={16} />
          </button>
          <h2 className="min-w-40 text-center text-sm font-bold first-letter:uppercase">
            {periodLabel(periodKey, range.start)}
          </h2>
          <button
            type="button"
            aria-label="Następny okres"
            onClick={() => setAnchor(shiftPeriod(periodKey, anchor, 1))}
            className="rounded-lg border border-zinc-800 p-2 text-zinc-300 hover:bg-zinc-900"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {loaded.error && !loading && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          Nie udało się wczytać kosztów, więc zysk jest niepełny. {loaded.error}
        </div>
      )}

      <div className={`space-y-4 ${loading ? 'opacity-50' : ''}`}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`${CARD} col-span-2`}>
            <div className="text-xs text-zinc-400">Zysk netto</div>
            <div className={`mt-1 text-5xl font-semibold ${data.profit < 0 ? 'text-red-400' : 'text-zinc-100'}`}>
              {formatMoney(data.profit)}
            </div>
            <div className="mt-1 text-xs text-zinc-400">
              {data.margin === null ? 'Brak przychodu w tym okresie' : `Marża ${Math.round(data.margin * 100)}%`}
            </div>
          </div>
          <Tile series={SERIES.revenue} value={data.revenue} note={`Zaakceptowane wyceny: ${data.sales.length}`} />
          <Tile series={SERIES.costs} value={data.costs} note={`Pozycje kosztów: ${data.costItems.length}`} />
        </div>

        {data.salesWithoutAmount > 0 && (
          <div className="rounded-lg border border-yellow-500/40 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-200">
            Zaakceptowane zamówienia bez kwoty: {data.salesWithoutAmount}. Nie liczą się do przychodu.{' '}
            {canEditQuote
              ? 'Otwórz je z listy „Przychody” i wpisz kwotę w kroku „1. Wycena”.'
              : 'Kwotę może uzupełnić wspólnik lub administrator.'}
          </div>
        )}

        {data.months.length > 1 && (
          <div className={CARD}>
            <FinanceChart months={data.months} />
            <table className="mt-4 w-full text-xs tabular-nums">
              <thead className="text-zinc-400">
                <tr className="border-b border-zinc-800">
                  <th className="py-1.5 text-left font-medium">Miesiąc</th>
                  <th className="py-1.5 text-right font-medium">Przychód</th>
                  <th className="py-1.5 text-right font-medium">Koszty</th>
                  <th className="py-1.5 text-right font-medium">Zysk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {data.months.map((m) => (
                  <tr key={m.date.getTime()}>
                    <td className="py-1.5 text-zinc-300">{m.date.toLocaleDateString('pl-PL', { month: 'long' })}</td>
                    <td className="py-1.5 text-right text-zinc-100">{formatMoney(m.revenue)}</td>
                    <td className="py-1.5 text-right text-zinc-100">{formatMoney(m.costs)}</td>
                    <td className={`py-1.5 text-right ${m.profit < 0 ? 'text-red-400' : 'text-zinc-100'}`}>
                      {formatMoney(m.profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="grid lg:grid-cols-2 gap-4 items-start">
          <section className={CARD}>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold">Koszty</h3>
              <button
                type="button"
                onClick={toggleForm}
                className="rounded-lg bg-brand-500 px-3 py-2 text-xs font-semibold text-zinc-950"
              >
                {form ? 'Anuluj' : '+ Dodaj koszt'}
              </button>
            </div>

            {form && (
              <form onSubmit={addCost} className="mt-3 grid grid-cols-2 gap-2 text-xs text-zinc-400">
                <label className="min-w-0">
                  Kwota netto (zł)
                  <input required inputMode="decimal" placeholder="0,00" {...field('amount')} />
                </label>
                <label className="min-w-0">
                  Data
                  <input required type="date" {...field('date')} />
                </label>
                <label className="min-w-0">
                  Kategoria
                  <select {...field('category')}>
                    {COST_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="min-w-0">
                  Zamówienie (opcja)
                  <select {...field('orderId')}>
                    <option value="">bez zamówienia</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_number} · {o.client_name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="col-span-2">
                  Opis
                  <input maxLength={500} placeholder="np. blacha na stopnie" {...field('description')} />
                </label>
                <button
                  type="submit"
                  disabled={saving}
                  className="col-span-2 h-10 rounded-lg bg-brand-500 text-sm font-semibold text-zinc-950 disabled:opacity-50"
                >
                  {saving ? 'Zapisuję…' : 'Zapisz koszt'}
                </button>
              </form>
            )}

            {data.categories.length > 1 && (
              <ul className="mt-4 space-y-2 text-xs">
                {data.categories.map(({ category, amount, share }) => (
                  <li key={category}>
                    <div className="flex justify-between gap-3">
                      <span className="text-zinc-300">{categoryLabel(category)}</span>
                      <span className="tabular-nums text-zinc-400">
                        {formatMoney(amount)} · {Math.round(share * 100)}%
                      </span>
                    </div>
                    <div className="mt-1 h-1 rounded bg-zinc-800">
                      <div
                        className="h-1 rounded"
                        style={{ width: `${share * 100}%`, background: SERIES.costs.color }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {data.costItems.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-500">{loading ? 'Wczytuję…' : 'Brak kosztów w tym okresie.'}</p>
            ) : (
              <ul className="mt-3 divide-y divide-zinc-800 text-xs">
                {data.costItems.map((c) => {
                  const order = ordersById[c.zamowienie_id];
                  return (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <div className="text-zinc-100 break-words">
                          {categoryLabel(c.category)}
                          {c.description && <span className="text-zinc-400"> · {c.description}</span>}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {fromDay(c.cost_date).toLocaleDateString('pl-PL')}
                          {order && ` · ${order.order_number} ${order.client_name}`}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="tabular-nums text-zinc-100">{formatMoney(Number(c.amount_net))}</span>
                        <button
                          type="button"
                          aria-label="Usuń koszt"
                          onClick={() => deleteCost(c)}
                          className="p-2 text-zinc-500 hover:text-red-300"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={CARD}>
            <h3 className="text-sm font-bold">Przychody</h3>
            {data.sales.length === 0 ? (
              <p className="mt-3 text-xs text-zinc-500">Brak zaakceptowanych wycen w tym okresie.</p>
            ) : (
              <ul className="mt-3 divide-y divide-zinc-800 text-xs">
                {data.sales.map(({ order, date, amount }) => (
                  <li key={order.id}>
                    <button
                      type="button"
                      onClick={() => onOpenOrder(order.id)}
                      className="flex w-full items-center justify-between gap-3 py-2 text-left"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-zinc-100">{order.client_name}</span>
                        <span className="block text-[11px] text-zinc-500">
                          <span className="font-mono">{order.order_number}</span> · {date.toLocaleDateString('pl-PL')}
                        </span>
                      </span>
                      <span className={`shrink-0 ${amount ? 'tabular-nums text-zinc-100' : 'text-yellow-300'}`}>
                        {amount ? formatMoney(amount) : 'brak kwoty'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <p className="text-[11px] text-zinc-500">
          Przychód to kwoty netto zaakceptowanych wycen, liczone w dniu akceptacji. Koszty to pozycje wpisane ręcznie.
        </p>
      </div>
    </div>
  );
}

function Tile({ series, value, note }) {
  return (
    <div className={CARD}>
      <div className="flex items-center gap-1.5 text-xs text-zinc-400">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: series.color }} />
        {series.label}
      </div>
      <div className="mt-1 text-xl font-semibold text-zinc-100">{formatMoney(value)}</div>
      <div className="mt-1 text-[11px] text-zinc-500">{note}</div>
    </div>
  );
}
