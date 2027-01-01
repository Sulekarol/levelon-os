import { useState } from 'react';
import { COST_CATEGORIES, EMPTY_AMOUNT, amountsOf, toDay } from '../lib/finance';
import { AmountFields } from './AmountFields';
import { CostAmounts } from './CostAmounts';

const INPUT = 'mt-1 block w-full min-w-0 h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100';

// koszt przy pozycji materiałowej: pokazanie, dopisanie później i usunięcie
export function MaterialCost({ costs, canAdd, canDelete, onAdd, onDelete }) {
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(e) {
    e.preventDefault();
    const amounts = amountsOf(draft.amount);
    if (!amounts) return setMessage('Wpisz kwotę większą od zera.');
    setSaving(true);
    const saved = await onAdd({ ...amounts, category: draft.category, cost_date: draft.date });
    setSaving(false);
    setMessage('');
    if (saved) setDraft(null);
  }

  return (
    <div className="w-full">
      {costs.map((c) => (
        <div key={c.id} className="flex items-center justify-between gap-2 border-t border-zinc-800/60 pt-2 mt-1">
          <span className="text-zinc-400">Koszt materiału</span>
          <CostAmounts cost={c} onDelete={canDelete(c) ? () => onDelete(c) : undefined} />
        </div>
      ))}

      {canAdd && costs.length === 0 && !draft && (
        <button
          type="button"
          onClick={() => setDraft({ amount: EMPTY_AMOUNT, category: 'inne', date: toDay(new Date()) })}
          className="text-brand-400 hover:underline py-1"
        >
          + Dodaj koszt materiału
        </button>
      )}

      {draft && (
        <form onSubmit={submit} className="grid grid-cols-2 gap-2 mt-2 text-zinc-400">
          <AmountFields
            className="col-span-2"
            value={draft.amount}
            onChange={(amount) => setDraft({ ...draft, amount })}
          />
          <label className="min-w-0">
            Kategoria
            <select
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value })}
              className={INPUT}
            >
              {COST_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0">
            Data
            <input
              required
              type="date"
              value={draft.date}
              onChange={(e) => setDraft({ ...draft, date: e.target.value })}
              className={INPUT}
            />
          </label>
          {message && <p className="col-span-2 text-yellow-300">{message}</p>}
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              setMessage('');
            }}
            className="h-10 rounded-lg border border-zinc-700 text-sm text-zinc-200"
          >
            Anuluj
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-10 rounded-lg bg-brand-500 text-sm font-semibold text-zinc-950 disabled:opacity-50"
          >
            {saving ? 'Zapisuję…' : 'Zapisz koszt'}
          </button>
        </form>
      )}
    </div>
  );
}
