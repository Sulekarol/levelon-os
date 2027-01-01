import { VAT_RATES, changeAmount } from '../lib/finance';

const INPUT = 'mt-1 block w-full min-w-0 h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100';

// netto i brutto przeliczają się nawzajem według wybranej stawki VAT
export function AmountFields({ value, onChange, className = '' }) {
  const set = (patch) => onChange(changeAmount(value, patch));
  return (
    <div className={`grid grid-cols-[1fr_1fr_5rem] gap-2 text-xs text-zinc-400 ${className}`}>
      <label className="min-w-0">
        Koszt netto
        <input
          inputMode="decimal"
          placeholder="0,00"
          value={value.net}
          onChange={(e) => set({ net: e.target.value, source: 'net' })}
          className={INPUT}
        />
      </label>
      <label className="min-w-0">
        Koszt brutto
        <input
          inputMode="decimal"
          placeholder="0,00"
          value={value.gross}
          onChange={(e) => set({ gross: e.target.value, source: 'gross' })}
          className={INPUT}
        />
      </label>
      <label className="min-w-0">
        VAT
        <select value={value.vat} onChange={(e) => set({ vat: Number(e.target.value) })} className={INPUT}>
          {VAT_RATES.map((rate) => (
            <option key={rate} value={rate}>
              {rate}%
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
