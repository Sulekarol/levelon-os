import React, { useMemo, useState } from 'react';

const STRUCTURE_TYPES = [
  { key: 'belka_centralna', label: 'Belka centralna', basePerStep: 420 },
  { key: 'blacha_policzkowa', label: 'Blacha policzkowa (policzki)', basePerStep: 520 },
  { key: 'zygzak', label: 'Konstrukcja zygzak', basePerStep: 610 },
];

const WOOD_TYPES = [
  { key: 'brak', label: 'Bez stopni (sama konstrukcja)', pricePerStep: 0 },
  { key: 'jesion', label: 'Jesion', pricePerStep: 360 },
  { key: 'dab_rustykalny', label: 'Dąb rustykalny', pricePerStep: 420 },
  { key: 'dab_aa', label: 'Dąb klasa AA', pricePerStep: 510 },
];

const BALUSTRADE_TYPES = [
  { key: 'brak', label: 'Brak balustrady', pricePerMeter: 0 },
  { key: 'pionowe', label: 'Balustrada pionowa (pręty/profile)', pricePerMeter: 650 },
  { key: 'poziome', label: 'Balustrada pozioma (linki/profile)', pricePerMeter: 580 },
  { key: 'szklo', label: 'Balustrada całoszklana', pricePerMeter: 1150 },
];

const COATING_TYPES = [
  { key: 'proszkowe_standard', label: 'Malowanie proszkowe (RAL standard)', multiplier: 1.0 },
  { key: 'proszkowe_struktura', label: 'Malowanie proszkowe (struktura/mat)', multiplier: 1.08 },
  { key: 'surowa', label: 'Stal surowa (bez malowania)', multiplier: 0.9 },
];

const DEFAULT_MARGIN_PCT = 0; // marżę dolicza się świadomie, ręcznie

export function StairCalculatorView({ onSendToOrders, canSetMargin }) {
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
  const marginPct = canSetMargin ? ownMarginPct : DEFAULT_MARGIN_PCT;
  const [vatRate, setVatRate] = useState(8); // 8% budownictwo mieszkaniowe / 23% standard
  const [notes, setNotes] = useState('');

  const calc = useMemo(() => {
    const steps = Math.max(1, Number(stepsCount) || 0);
    const winders = Math.max(0, Math.min(steps, Number(windersCount) || 0));
    const meters = Math.max(0, Number(balustradeMeters) || 0);
    const km = Math.max(0, Number(distanceKm) || 0);
    const margin = Math.max(0, Number(marginPct) || 0);

    const structure = STRUCTURE_TYPES.find((s) => s.key === structureKey) || STRUCTURE_TYPES[0];
    const wood = WOOD_TYPES.find((w) => w.key === woodKey) || WOOD_TYPES[0];
    const balustrade = BALUSTRADE_TYPES.find((b) => b.key === balustradeKey) || BALUSTRADE_TYPES[0];
    const coating = COATING_TYPES.find((c) => c.key === coatingKey) || COATING_TYPES[0];

    // Konstrukcja + dopłata za zabiegi (+120 zł/stopień zabiegowy)
    const rawStructureCost = (steps * structure.basePerStep + winders * 120) * coating.multiplier;
    const woodCost = steps * wood.pricePerStep + winders * (wood.pricePerStep > 0 ? 150 : 0);
    const balustradeCost = meters * balustrade.pricePerMeter;

    // Montaż i logistyka (2x trasa w obie strony: 4 zł/km)
    const assemblyCost = includeAssembly ? 2200 + steps * 90 : 0;
    const transportCost = includeAssembly ? km * 2 * 4 : 0;

    const baseCost = rawStructureCost + woodCost + balustradeCost + assemblyCost + transportCost;
    // bez marży cena to dokładnie koszt: zaokrąglenie do 50 zł mogłoby zejść poniżej kosztu
    const netTotal =
      margin > 0 ? Math.round((baseCost * (1 + margin / 100)) / 50) * 50 : Math.round(baseCost);
    const profitNet = margin > 0 ? netTotal - baseCost : 0;
    const grossTotal = Math.round(netTotal * (1 + vatRate / 100));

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
  }, [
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
  ]);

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
          <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-zinc-400">
            Ceny orientacyjne netto
          </span>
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
                  {s.label} ({s.basePerStep} zł/st.)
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
                  {w.label} {w.pricePerStep > 0 ? `(${w.pricePerStep} zł/st.)` : ''}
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
                  {b.label} {b.pricePerMeter > 0 ? `(${b.pricePerMeter} zł/mb)` : ''}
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
              disabled={!canSetMargin}
              onChange={(e) => setMarginPct(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 disabled:opacity-40 px-3 py-2 text-zinc-100"
            />
            {!canSetMargin && (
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

          <div className="divide-y divide-zinc-800 text-xs">
            <Row label="Konstrukcja stalowa" value={calc.rawStructureCost} />
            <Row label="Stopnie drewniane" value={calc.woodCost} />
            <Row label="Balustrada" value={calc.balustradeCost} />
            <Row label="Montaż" value={calc.assemblyCost} />
            <Row label="Dojazd (tam i z powrotem)" value={calc.transportCost} />
            <Row label="Koszt bazowy (netto)" value={calc.baseCost} strong />
            <Row label={`Marża (${marginPct}%)`} value={calc.profitNet} accent />
          </div>
        </div>

        <div className="space-y-3 pt-3 border-t border-zinc-800">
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
