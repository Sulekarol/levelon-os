import { useState } from 'react';
import { supabase } from '../supabaseClient';
import { PRICE_GROUPS, parsePrice } from '../lib/pricing';

// edycja stawek kalkulatora; prawo zapisu mają tylko wspólnicy i administrator (pilnuje też baza)
export function PriceListView({ prices, onClose, onSaved }) {
  const [draft, setDraft] = useState(() =>
    Object.fromEntries(Object.entries(prices).map(([key, value]) => [key, String(value).replace('.', ',')]))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const changed = Object.keys(draft).filter((key) => parsePrice(draft[key]) !== prices[key]);

  function close() {
    if (!changed.length || window.confirm('Masz niezapisane zmiany w cenniku. Wyjść bez zapisu?')) onClose();
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    const rows = changed.map((key) => ({ klucz: key, wartosc: parsePrice(draft[key]) }));
    if (rows.some((row) => row.wartosc === null)) return setError('W każdym polu wpisz liczbę: 0 lub większą.');
    setSaving(true);
    const { error: saveError } = await supabase.from('cennik').upsert(rows, { onConflict: 'klucz' });
    setSaving(false);
    if (saveError) return setError(`Nie zapisano: ${saveError.message}`);
    onSaved();
  }

  return (
    <form onSubmit={handleSave} className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-zinc-100">Cennik</h2>
          <p className="text-xs text-zinc-400">
            Stawki netto, po których liczy Kalkulator. Zmiana dotyczy nowych wycen, zapisanych zamówień nie rusza.
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          className="shrink-0 rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-200 hover:bg-zinc-900"
        >
          Wróć
        </button>
      </div>

      {PRICE_GROUPS.map((group) => (
        <section key={group.title} className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
          <h3 className="text-sm font-bold text-brand-400">{group.title}</h3>
          {group.note && <p className="text-xs text-zinc-500">{group.note}</p>}
          <div className="mt-2 divide-y divide-zinc-800">
            {group.items.map((item) => (
              <label key={item.key} className="flex items-center justify-between gap-3 py-2 text-xs">
                <span className="text-zinc-300">{item.label}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={draft[item.key]}
                    onChange={(e) => setDraft({ ...draft, [item.key]: e.target.value })}
                    className="h-10 w-20 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-right font-mono text-base text-zinc-100"
                  />
                  <span className="w-16 text-zinc-500">{item.unit}</span>
                </span>
              </label>
            ))}
          </div>
        </section>
      ))}

      <div className="sticky bottom-3 space-y-2">
        {error && (
          <p role="alert" className="rounded-lg border border-red-500/40 bg-zinc-950 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving || !changed.length}
          className="w-full rounded-lg bg-brand-500 hover:bg-brand-600 py-3 text-sm font-semibold text-zinc-950 shadow-lg disabled:bg-zinc-800 disabled:text-zinc-500"
        >
          {saving ? 'Zapisuję…' : changed.length ? `Zapisz cennik (zmian: ${changed.length})` : 'Zapisz cennik'}
        </button>
      </div>
    </form>
  );
}
