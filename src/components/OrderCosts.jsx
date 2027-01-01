import { useState } from 'react';
import {
  COST_CATEGORIES,
  EMPTY_AMOUNT,
  amountsOf,
  categoryLabel,
  formatMoney,
  fromDay,
  sumCosts,
  toDay,
} from '../lib/finance';
import { stageLabel } from '../lib/workflow';
import { AmountFields } from './AmountFields';
import { CostAmounts } from './CostAmounts';

const INPUT = 'mt-1 block w-full min-w-0 h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-sm text-zinc-100';
const SHORT = 3;

// wszystkie koszty zamówienia; widoczne na każdym etapie
export function OrderCosts({ costs, loading, error, materials, stageKey, showTotal, canAdd, canDelete, onAdd, onDelete }) {
  const [draft, setDraft] = useState(null); // null = formularz zwinięty
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [showAll, setShowAll] = useState(false);

  const total = sumCosts(costs);
  const materialName = Object.fromEntries(materials.map((m) => [m.id, m.material_type]));
  const visible = showAll ? costs : costs.slice(0, SHORT);

  function toggleForm() {
    setMessage('');
    setDraft(draft ? null : { amount: EMPTY_AMOUNT, category: 'inne', description: '', date: toDay(new Date()) });
  }

  async function submit(e) {
    e.preventDefault();
    const amounts = amountsOf(draft.amount);
    if (!amounts) return setMessage('Wpisz kwotę większą od zera.');
    setSaving(true);
    const saved = await onAdd({
      ...amounts,
      cost_date: draft.date,
      category: draft.category,
      description: draft.description.trim(),
      stage_key: stageKey,
    });
    setSaving(false);
    setMessage('');
    if (saved) setDraft(null);
  }

  const field = (name) => ({
    value: draft[name],
    onChange: (e) => setDraft({ ...draft, [name]: e.target.value }),
    className: INPUT,
  });

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3 text-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-zinc-100">Koszty projektu ({loading ? '…' : costs.length})</h3>
          {showTotal ? (
            !loading && (
              <p className="mt-0.5 text-zinc-300">
                Razem: <b className="text-zinc-100">{formatMoney(total.net)}</b> netto · {formatMoney(total.gross)} brutto
              </p>
            )
          ) : (
            <p className="mt-0.5 text-zinc-500">Widzisz koszty materiałów i własne wpisy.</p>
          )}
        </div>
        {canAdd && (
          <button
            type="button"
            onClick={toggleForm}
            className="shrink-0 rounded-lg bg-brand-500 px-3 py-2 font-semibold text-zinc-950"
          >
            {draft ? 'Anuluj' : '+ Dodaj koszt'}
          </button>
        )}
      </div>

      {error && <p className="text-red-300">Nie udało się wczytać kosztów: {error}</p>}

      {draft && (
        <form onSubmit={submit} className="grid grid-cols-2 gap-2 rounded-lg border border-zinc-800 p-3 text-zinc-400">
          <p className="col-span-2">Nowy koszt na etapie: {stageLabel(stageKey)}</p>
          <label className="col-span-2">
            Opis
            <input maxLength={500} placeholder="np. paliwo, dojazd, dodatkowe profile" {...field('description')} />
          </label>
          <AmountFields
            className="col-span-2"
            value={draft.amount}
            onChange={(amount) => setDraft({ ...draft, amount })}
          />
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
            Data
            <input required type="date" {...field('date')} />
          </label>
          {message && <p className="col-span-2 text-yellow-300">{message}</p>}
          <button
            type="submit"
            disabled={saving}
            className="col-span-2 h-10 rounded-lg bg-brand-500 text-sm font-semibold text-zinc-950 disabled:opacity-50"
          >
            {saving ? 'Zapisuję…' : 'Zapisz koszt'}
          </button>
        </form>
      )}

      {costs.length > 0 && (
        <ul className="divide-y divide-zinc-800">
          {visible.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <div className="text-zinc-100 break-words">
                  {categoryLabel(c.category)}
                  {(c.description || materialName[c.material_id]) && (
                    <span className="text-zinc-400"> · {c.description || materialName[c.material_id]}</span>
                  )}
                </div>
                <div className="text-[11px] text-zinc-500">
                  {fromDay(c.cost_date).toLocaleDateString('pl-PL')}
                  {c.stage_key && ` · ${stageLabel(c.stage_key)}`}
                </div>
              </div>
              <CostAmounts cost={c} onDelete={canDelete(c) ? () => onDelete(c) : undefined} />
            </li>
          ))}
        </ul>
      )}

      {costs.length > SHORT && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="text-brand-400 hover:underline">
          {showAll ? 'Zwiń listę' : `Pokaż wszystkie (${costs.length})`}
        </button>
      )}
    </section>
  );
}
