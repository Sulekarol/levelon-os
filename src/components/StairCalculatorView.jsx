import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import {
  COATING_TYPES,
  DEFAULT_PRICES,
  calculateQuote,
  groupTypes,
  mergePrices,
} from '../lib/pricing';
import { buildQuoteMessage } from '../lib/quoteMessage';
import { PriceListView } from './PriceListView';
import { QuoteMessage } from './QuoteMessage';

// cennik ustawiony przez administratora, pobierany przy każdym wejściu w Kalkulator
function usePriceList() {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState({ version: -1, prices: DEFAULT_PRICES, types: groupTypes([]), error: '' });
  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from('cennik').select('klucz, wartosc'),
      supabase.from('rodzaje').select('id, grupa, kod, nazwa, stawka, opis, kolejnosc'),
    ]).then(([prices, types]) => {
      if (!active) return;
      setLoaded({
        version,
        prices: mergePrices(prices.data || []),
        types: groupTypes(types.data || []),
        error: prices.error?.message || types.error?.message || '',
      });
    });
    return () => {
      active = false;
    };
  }, [version]);
  const status = loaded.version !== version ? 'loading' : loaded.error ? 'error' : 'ready';
  return { prices: loaded.prices, types: loaded.types, status, reload: () => setVersion((v) => v + 1) };
}

// wybrany rodzaj, a dopóki nic nie wybrano: domyślny albo pierwszy z listy
const chosen = (list, id, kod) =>
  id === 'brak' ? null : list.find((t) => t.id === id) || list.find((t) => t.kod === kod) || list[0] || null;

export function StairCalculatorView({ onSendToOrders, canSetPrice, canEditPriceList, onToast }) {
  const { prices, types, status, reload } = usePriceList();
  const [editingPrices, setEditingPrices] = useState(false);
  const [sending, setSending] = useState(false);
  const [stepsCount, setStepsCount] = useState(16);
  const [structureId, setStructureId] = useState('');
  const [woodId, setWoodId] = useState('');
  const [balustradeId, setBalustradeId] = useState('');
  const [balustradeMeters, setBalustradeMeters] = useState(5);
  const [upperFrom, setUpperFrom] = useState('');
  const [upperTo, setUpperTo] = useState('');
  const [led, setLed] = useState(false);
  const [coatingKey, setCoatingKey] = useState('proszkowe_standard');
  const [windersCount, setWindersCount] = useState(0); // stopnie zabiegowe
  const [includeAssembly, setIncludeAssembly] = useState(true);
  const [distanceKm, setDistanceKm] = useState(40);
  // marża z Cennika obowiązuje wszystkich; kto ma prawo, może ją zmienić dla jednej wyceny
  const [ownMarginPct, setMarginPct] = useState(null);
  const marginPct = canSetPrice && ownMarginPct !== null ? ownMarginPct : prices['marza.domyslna'];
  const [vatRate, setVatRate] = useState(8); // 8% budownictwo mieszkaniowe / 23% standard
  const [notes, setNotes] = useState('');

  const ready = status === 'ready';
  const structure = chosen(types.konstrukcja, structureId, 'belka_centralna');
  const wood = chosen(types.stopnie, woodId, 'dab_rustykalny');
  const balustrade = chosen(types.balustrada, balustradeId, 'pionowe');
  const ledAvailable = prices['led.stala'] > 0 || prices['led.stopien'] > 0;
  const label = (type, unit) => `${type.nazwa} (${type.stawka.toLocaleString('pl-PL')} ${unit})`;

  const calc = calculateQuote(
    {
      stepsCount,
      windersCount,
      structure,
      wood,
      balustrade,
      balustradeMeters,
      upperFrom,
      upperTo,
      led: led && ledAvailable,
      coatingKey,
      includeAssembly,
      distanceKm,
      marginPct,
      vatRate,
    },
    prices
  );
  const money = (from, to) =>
    to > from
      ? `${from.toLocaleString('pl-PL')}–${to.toLocaleString('pl-PL')} zł`
      : `${from.toLocaleString('pl-PL')} zł`;

  async function handleTransfer() {
    const woodName = wood ? wood.nazwa : 'bez stopni';
    const upper = calc.upperTo > calc.upperFrom ? `${calc.upperFrom}–${calc.upperTo}` : calc.upperFrom;
    const scopeParts = [
      `${stepsCount} stopni${windersCount > 0 ? ` (w tym ${windersCount} zabieg.)` : ''}`,
      `Konstrukcja: ${structure.nazwa}`,
      `Stopnie: ${woodName}`,
      calc.meters > 0 ? `Balustrada: ${balustrade.nazwa} (${calc.meters} mb)` : null,
      calc.upperFrom > 0 ? `Balustrada na piętrze: ${balustrade.nazwa} (${upper} mb)` : null,
      `Powłoka: ${calc.coating.label}`,
      calc.led ? 'Oświetlenie LED' : null,
      includeAssembly ? `Montaż + dojazd (${distanceKm} km)` : 'Bez montażu',
      `VAT ${vatRate}% (brutto: ${money(calc.grossTotal, calc.grossTotalTo)})`,
      calc.netTotalTo > calc.netTotal ? `Widełki netto: ${money(calc.netTotal, calc.netTotalTo)}` : null,
      notes.trim() ? `Uwagi: ${notes.trim()}` : null,
    ].filter(Boolean);

    setSending(true);
    await onSendToOrders({
      structure_type: `${structure.nazwa} — ${woodName}`,
      quote_amount_net: calc.netTotal,
      scope_summary: scopeParts.join(' | '),
    });
    setSending(false);
  }

  if (editingPrices) {
    return (
      <PriceListView
        prices={prices}
        types={types}
        onClose={() => setEditingPrices(false)}
        onSaved={(changed) => {
          setEditingPrices(false);
          // nowa domyślna marża zastępuje wpisaną wcześniej dla pojedynczej wyceny
          if (changed.includes('marza.domyslna')) setMarginPct(null);
          reload();
          onToast('Zapisano cennik.');
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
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
            {canEditPriceList && (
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
              value={structure?.id ?? ''}
              onChange={(e) => setStructureId(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            >
              {types.konstrukcja.map((t) => (
                <option key={t.id} value={t.id}>
                  {label(t, 'zł/st.')}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Stopnie drewniane</span>
            <select
              value={wood?.id ?? 'brak'}
              onChange={(e) => setWoodId(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            >
              <option value="brak">Bez stopni (sama konstrukcja)</option>
              {types.stopnie.map((t) => (
                <option key={t.id} value={t.id}>
                  {label(t, 'zł/st.')}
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
              value={balustrade?.id ?? 'brak'}
              onChange={(e) => setBalustradeId(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
            >
              <option value="brak">Brak balustrady</option>
              {types.balustrada.map((t) => (
                <option key={t.id} value={t.id}>
                  {label(t, 'zł/mb')}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-zinc-400">Balustrada na schodach (mb)</span>
            <input
              type="number"
              min="0"
              step="0.5"
              disabled={!balustrade}
              value={balustradeMeters}
              onChange={(e) => setBalustradeMeters(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 disabled:opacity-40 px-3 py-2 text-zinc-100"
            />
          </label>

          <div className="space-y-1">
            <span className="block text-zinc-400">Balustrada na piętrze, „ogródek” (mb)</span>
            <div className="flex items-center gap-2">
              {[
                ['od', upperFrom, setUpperFrom],
                ['do', upperTo, setUpperTo],
              ].map(([name, value, set]) => (
                <input
                  key={name}
                  type="number"
                  min="0"
                  step="0.5"
                  aria-label={`Balustrada na piętrze ${name} (mb)`}
                  placeholder={name === 'od' ? 'od' : 'do (opcja)'}
                  disabled={!balustrade}
                  value={value}
                  onChange={(e) => set(e.target.value)}
                  className="w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 disabled:opacity-40 px-3 py-2 text-zinc-100"
                />
              ))}
            </div>
          </div>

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

          <label className="flex items-center gap-2 min-h-9 text-zinc-200 cursor-pointer sm:col-span-2">
            <input
              type="checkbox"
              checked={led && ledAvailable}
              disabled={!ledAvailable}
              onChange={(e) => setLed(e.target.checked)}
              className="rounded border-zinc-700"
            />
            <span>
              Oświetlenie LED
              {ready && !ledAvailable && <span className="block text-zinc-500">Cenę ustawia administrator w Cenniku.</span>}
            </span>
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
            <span className="block text-zinc-500">
              {canSetPrice ? 'Zmiana tutaj dotyczy tylko tej wyceny.' : 'Ustawia ją administrator w Cenniku.'}
            </span>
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
            <Row label="Balustrada na schodach" value={calc.balustradeCost} />
            {calc.upperFrom > 0 && <Row label="Balustrada na piętrze" value={calc.upperCost} />}
            {calc.led && <Row label="Oświetlenie LED" value={calc.ledCost} />}
            <Row label="Montaż" value={calc.assemblyCost} />
            <Row label="Dojazd (tam i z powrotem)" value={calc.transportCost} />
            <Row label="Razem z cennika (netto)" value={calc.baseCost} strong />
            <Row label={`Marża (${marginPct}%)`} value={calc.profitNet} accent />
          </div>
        </div>

        <div className={`space-y-3 pt-3 border-t border-zinc-800 ${ready ? '' : 'hidden'}`}>
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-zinc-400">Cena netto</span>
            <span className={`${calc.netTotalTo > calc.netTotal ? 'text-lg' : 'text-2xl'} font-black text-zinc-100 font-mono`}>
              {money(calc.netTotal, calc.netTotalTo)}
            </span>
          </div>
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-zinc-400">Cena brutto (VAT {vatRate}%)</span>
            <span className="font-mono text-zinc-300 font-semibold">
              {money(calc.grossTotal, calc.grossTotalTo)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleTransfer}
            disabled={sending || !structure}
            className="w-full rounded-lg bg-brand-500 hover:bg-brand-600 text-zinc-950 font-semibold py-2.5 text-xs transition"
          >
            {sending ? 'Dodaję…' : 'Dodaj do zamówień'}
          </button>
        </div>
      </div>
    </div>

    {ready && structure && <QuoteMessage text={buildQuoteMessage(calc)} onToast={onToast} />}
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
