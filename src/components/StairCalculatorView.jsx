import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import {
  BALUSTRADE_TYPES,
  COATING_TYPES,
  DEFAULT_PRICES,
  STRUCTURE_TYPES,
  WOOD_TYPES,
  calculateQuote,
  mergePrices,
} from '../lib/pricing';
import { PriceListView } from './PriceListView';

const DEFAULT_MARGIN_PCT = 0; // marżę dolicza się świadomie, ręcznie

// stawki ustawione przez wspólników, pobierane przy każdym wejściu w Kalkulator
function usePriceList() {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState({ version: -1, prices: DEFAULT_PRICES, error: '' });
  useEffect(() => {
    let active = true;
    supabase
      .from('cennik')
      .select('klucz, wartosc')
      .then(({ data, error }) => {
        if (active) setLoaded({ version, prices: mergePrices(data || []), error: error?.message || '' });
      });
    return () => {
      active = false;
    };
  }, [version]);
  const status = loaded.version !== version ? 'loading' : loaded.error ? 'error' : 'ready';
  return { prices: loaded.prices, status, reload: () => setVersion((v) => v + 1) };
}

export function StairCalculatorView({ onSendToOrders, canSetPrice, onToast }) {
  const priceList = usePriceList();
  const [editingPrices, setEditingPrices] = useState(false);
  const [sending, setSending] = useState(false);
  const [stepsCount, setStepsCount] = useState(16);
  const [structureKey, setStructureKey] = useState('belka_centralna');
  const [woodKey, setWoodKey] = useState('dab_rustykalny');
  const [balustradeKey, setBalustradeKey] = useState('pionowe');
  const [balustradeMeters, setBalustradeMeters] = useState(5);
  const [coatingKey, setCoatingKey] = useState('proszkowe_standard');
  const [windersCount, setWindersCount] = useState(0); // stopnie zabiegowe
  const [includeAssembly, setIncludeAssembly] = useState(true);
  const [distanceKm, setDistanceKm] = useState(40);
  const [ownMarginPct, setMarginPct] = useState(DEFAULT_MARGIN_PCT);
  // bez uprawnienia wycena jest zawsze bez marży
  const marginPct = canSetPrice ? ownMarginPct : DEFAULT_MARGIN_PCT;
  const [vatRate, setVatRate] = useState(8); // 8% budownictwo mieszkaniowe / 23% standard
  const [notes, setNotes] = useState('');

  const { prices, status, reload } = priceList;
  const ready = status === 'ready';
  const rate = (key, unit) => (ready ? ` (${prices[key].toLocaleString('pl-PL')} ${unit})` : '');

  const calc = useMemo(
    () =>
      calculateQuote(
        {
          stepsCount,
          structureKey,
          woodKey,
          balustradeKey,
          balustradeMeters,
          coatingKey,
          windersCount,
          includeAssembly,
          distanceKm,
          marginPct,
          vatRate,
        },
        prices
      ),
    [
      stepsCount,
      structureKey,
      woodKey,
      balustradeKey,
      balustradeMeters,
      coatingKey,
      windersCount,
      includeAssembly,
      distanceKm,
      marginPct,
      vatRate,
      prices,
    ]
  );

  async function handleTransfer() {
    const scopeParts = [
      `${stepsCount} stopni${windersCount > 0 ? ` (w tym ${windersCount} zabieg.)` : ''}`,
      `Konstrukcja: ${calc.structureLabel}`,
      `Stopnie: ${calc.woodLabel}`,
      balustradeKey !== 'brak' ? `Balustrada: ${calc.balustradeLabel} (${balustradeMeters} mb)` : null,
      `Powłoka: ${calc.coatingLabel}`,
      includeAssembly ? `Montaż + dojazd (${distanceKm} km)` : 'Bez montażu',
      `VAT ${vatRate}% (brutto: ${calc.grossTotal.toLocaleString('pl-PL')} zł)`,
      notes.trim() ? `Uwagi: ${notes.trim()}` : null,
    ].filter(Boolean);

    setSending(true);
    await onSendToOrders({
      structure_type: `${calc.structureLabel} — ${calc.woodLabel}`,
      quote_amount_net: calc.netTotal,
      scope_summary: scopeParts.join(' | '),
    });
    setSending(false);
  }

  if (editingPrices) {
    return (
      <PriceListView
        prices={prices}
        onClose={() => setEditingPrices(false)}
        onSaved={() => {
          setEditingPrices(false);
          reload();
          onToast('Zapisano cennik.');
        }}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Lewa kolumna: parametry */}
      <div className="lg:col-span-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-zinc-100">Kalkulator wyceny schodów</h2>
            <p className="text-xs text-zinc-400">
              Szybka kalkulacja konstrukcji stalowej, stopni drewnianych, balustrady i montażu.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-zinc-400">
              Ceny orientacyjne netto
            </span>
            {canSetPrice && (
              <button
                type="button"
                onClick={() => setEditingPrices(true)}
                disabled={!ready}
                className="rounded-lg border border-brand-500/60 px-3 py-1.5 text-xs font-semibold text-brand-400 hover:bg-zinc-900 disabled:opacity-40"
              >
                Cennik
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <label className="space-y-1">
            <span className="text-zinc-400">Rodzaj konstrukcji</span>
            <select
              value={structureKey}
              onChange={(e) => setStructureKey(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            >
              {STRUCTURE_TYPES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label + rate(`konstrukcja.${s.key}`, 'zł/st.')}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Stopnie drewniane</span>
            <select
              value={woodKey}
              onChange={(e) => setWoodKey(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            >
              {WOOD_TYPES.map((w) => (
                <option key={w.key} value={w.key}>
                  {w.label + ('price' in w ? rate(`stopnie.${w.key}`, 'zł/st.') : '')}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Liczba stopni</span>
            <input
              type="number"
              min="1"
              max="60"
              value={stepsCount}
              onChange={(e) => setStepsCount(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            />
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">W tym stopnie zabiegowe</span>
            <input
              type="number"
              min="0"
              max={stepsCount}
              value={windersCount}
              onChange={(e) => setWindersCount(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            />
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Balustrada</span>
            <select
              value={balustradeKey}
              onChange={(e) => setBalustradeKey(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            >
              {BALUSTRADE_TYPES.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.label + ('price' in b ? rate(`balustrada.${b.key}`, 'zł/mb') : '')}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Długość balustrady (mb)</span>
            <input
              type="number"
              min="0"
              step="0.5"
              disabled={balustradeKey === 'brak'}
              value={balustradeMeters}
              onChange={(e) => setBalustradeMeters(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 disabled:opacity-40 px-3 py-2 text-zinc-100"
            />
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Wykończenie / malarnia</span>
            <select
              value={coatingKey}
              onChange={(e) => setCoatingKey(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            >
              {COATING_TYPES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Stawka VAT (%)</span>
            <select
              value={vatRate}
              onChange={(e) => setVatRate(Number(e.target.value))}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            >
              <option value={8}>8% (budownictwo mieszkaniowe)</option>
              <option value={23}>23% (firma / standard)</option>
            </select>
          </label>
        </div>

        {/* Montaż, dystans, marża */}
        <div className="pt-3 border-t border-zinc-800 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs items-end">
          <label className="flex items-center gap-2 h-9 text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={includeAssembly}
              onChange={(e) => setIncludeAssembly(e.target.checked)}
              className="rounded border-zinc-700"
            />
            <span>Montaż u klienta</span>
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Odległość (km w 1 stronę)</span>
            <input
              type="number"
              min="0"
              disabled={!includeAssembly}
              value={distanceKm}
              onChange={(e) => setDistanceKm(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 disabled:opacity-40 px-3 py-2 text-zinc-100"
            />
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Marża (%)</span>
            <input
              type="number"
              min="0"
              max="200"
              value={marginPct}
              disabled={!canSetPrice}
              onChange={(e) => setMarginPct(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 disabled:opacity-40 px-3 py-2 text-zinc-100"
            />
            {!canSetPrice && (
              <span className="block text-zinc-500">Zmieniają ją wspólnicy i administrator.</span>
            )}
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-zinc-400">Dodatkowe uwagi do wyceny</span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="np. RAL 9005 mat, termin preferowany kwiecień..."
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
          />
        </label>
      </div>

      {/* Prawa kolumna: podsumowanie kosztów */}
      <div className="rounded-xl border border-brand-500/40 bg-zinc-900/90 p-5 flex flex-col justify-between gap-5">
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-brand-400 uppercase tracking-wider">
            Podsumowanie wyceny
          </h3>

          {status === 'loading' && <p className="text-xs text-zinc-400">Wczytuję cennik…</p>}
          {status === 'error' && (
            <div role="alert" className="space-y-2 text-xs text-red-300">
              <p>Nie udało się pobrać cennika, więc wycena jest wstrzymana.</p>
              <button type="button" onClick={reload} className="rounded-lg border border-zinc-700 px-3 py-2 text-zinc-200">
                Spróbuj ponownie
              </button>
            </div>
          )}

          <div className={`divide-y divide-zinc-800 text-xs ${ready ? '' : 'hidden'}`}>
            <Row label="Konstrukcja stalowa" value={calc.rawStructureCost} />
            <Row label="Stopnie drewniane" value={calc.woodCost} />
            <Row label="Balustrada" value={calc.balustradeCost} />
            <Row label="Montaż" value={calc.assemblyCost} />
            <Row label="Dojazd (tam i z powrotem)" value={calc.transportCost} />
            <Row label="Razem z cennika (netto)" value={calc.baseCost} strong />
            <Row label={`Marża (${marginPct}%)`} value={calc.profitNet} accent />
          </div>
        </div>

        <div className={`space-y-3 pt-3 border-t border-zinc-800 ${ready ? '' : 'hidden'}`}>
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-zinc-400">Cena netto</span>
            <span className="text-2xl font-black text-zinc-100 font-mono">
              {calc.netTotal.toLocaleString('pl-PL')} zł
            </span>
          </div>
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-zinc-400">Cena brutto (VAT {vatRate}%)</span>
            <span className="font-mono text-zinc-300 font-semibold">
              {calc.grossTotal.toLocaleString('pl-PL')} zł
            </span>
          </div>

          <button
            type="button"
            onClick={handleTransfer}
            disabled={sending}
            className="w-full rounded-lg bg-brand-500 hover:bg-brand-600 text-zinc-950 font-semibold py-2.5 text-xs transition"
          >
            {sending ? 'Dodaję…' : 'Dodaj do zamówień'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, strong = false, accent = false }) {
  return (
    <div className="py-2 flex items-center justify-between gap-2">
      <span className={strong ? 'text-zinc-200 font-semibold' : 'text-zinc-400'}>{label}</span>
      <span
        className={`font-mono ${
          accent
            ? 'text-emerald-400 font-semibold'
            : strong
            ? 'text-zinc-100 font-semibold'
            : 'text-zinc-300'
        }`}
      >
        {Math.round(value).toLocaleString('pl-PL')} zł
      </span>
    </div>
  );
}
