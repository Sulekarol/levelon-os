import { useState } from 'react';
import { supabase } from '../supabaseClient';
import { GROUPS, PRICE_GROUPS, parsePrice } from '../lib/pricing';

const INPUT = 'rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-base text-zinc-100';
const CARD = 'rounded-xl border border-zinc-800 bg-zinc-900/70 p-4';
const toText = (value) => String(value).replace('.', ',');

const isEdited = (row) =>
  row.nazwa.trim() !== row.saved.nazwa ||
  parsePrice(row.stawka) !== row.saved.stawka ||
  row.opis.trim() !== row.saved.opis;

const values = (row) => ({
  grupa: row.grupa,
  nazwa: row.nazwa.trim(),
  stawka: parsePrice(row.stawka),
  opis: row.opis.trim(),
  kolejnosc: row.kolejnosc,
});

// edycja cennika; prawo zapisu ma tylko administrator (pilnuje też baza)
export function PriceListView({ prices, types, onClose, onSaved }) {
  const [draft, setDraft] = useState(() =>
    Object.fromEntries(Object.entries(prices).map(([key, value]) => [key, toText(value)]))
  );
  // saved = stan w bazie; nowe, jeszcze niezapisane pozycje go nie mają
  const [rows, setRows] = useState(() =>
    GROUPS.flatMap((group) => types[group.key]).map((type) => ({
      ...type,
      key: type.id,
      stawka: toText(type.stawka),
      opis: type.opis || '',
      saved: { ...type, opis: type.opis || '' },
    }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const changedPrices = Object.keys(draft).filter((key) => parsePrice(draft[key]) !== prices[key]);
  const removed = rows.filter((row) => row.removed);
  const added = rows.filter((row) => !row.saved);
  const edited = rows.filter((row) => row.saved && !row.removed && isEdited(row));
  const changes = changedPrices.length + removed.length + added.length + edited.length;

  const update = (key, patch) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function add(grupa) {
    const last = Math.max(0, ...rows.filter((r) => r.grupa === grupa).map((r) => r.kolejnosc));
    const key = `nowy-${grupa}-${last + 10}`; // jedyny w grupie, bo kolejność rośnie
    setRows([...rows, { key, grupa, nazwa: '', stawka: '', opis: '', kolejnosc: last + 10, open: true }]);
  }

  function remove(row) {
    if (row.saved) update(row.key, { removed: true });
    else setRows(rows.filter((r) => r.key !== row.key));
  }

  function close() {
    if (!changes || window.confirm('Masz niezapisane zmiany w cenniku. Wyjść bez zapisu?')) onClose();
  }

  function problem() {
    const kept = rows.filter((row) => !row.removed);
    if (kept.some((row) => !row.nazwa.trim())) return 'Wpisz nazwę przy każdym rodzaju.';
    if (
      kept.some((row) => parsePrice(row.stawka) === null) ||
      changedPrices.some((key) => parsePrice(draft[key]) === null)
    ) {
      return 'W każdym polu ze stawką wpisz liczbę: 0 lub większą.';
    }
    const names = kept.map((row) => `${row.grupa}/${row.nazwa.trim().toLocaleLowerCase('pl')}`);
    if (new Set(names).size !== names.length) return 'Dwa rodzaje w jednej grupie mają tę samą nazwę.';
    if (!kept.some((row) => row.grupa === 'konstrukcja')) return 'Zostaw przynajmniej jeden rodzaj konstrukcji.';
    return '';
  }

  async function handleSave(e) {
    e.preventDefault();
    const message = problem();
    setError(message);
    if (message) return;
    setSaving(true);
    const fail = (dbError) => {
      setSaving(false);
      setError(`Nie zapisano wszystkiego: ${dbError.message}`);
    };
    const table = () => supabase.from('rodzaje');

    if (removed.length) {
      const { error: dbError } = await table().delete().in('id', removed.map((r) => r.id));
      if (dbError) return fail(dbError);
      setRows((all) => all.filter((r) => !r.removed));
    }
    if (edited.length) {
      const { error: dbError } = await table().upsert(
        edited.map((r) => ({ id: r.id, kod: r.saved.kod, ...values(r) })),
        { onConflict: 'id' }
      );
      if (dbError) return fail(dbError);
    }
    if (added.length) {
      const { data, error: dbError } = await table().insert(added.map(values)).select('id, nazwa, grupa');
      if (dbError) return fail(dbError);
      // gdyby dalszy zapis się nie udał, ponowna próba nie doda tych pozycji drugi raz
      setRows((all) =>
        all.map((r) => {
          const done = !r.saved && data.find((d) => d.grupa === r.grupa && d.nazwa === r.nazwa.trim());
          return done ? { ...r, id: done.id, saved: { ...values(r), id: done.id, kod: null } } : r;
        })
      );
    }
    if (changedPrices.length) {
      const { error: dbError } = await supabase.from('cennik').upsert(
        changedPrices.map((key) => ({ klucz: key, wartosc: parsePrice(draft[key]) })),
        { onConflict: 'klucz' }
      );
      if (dbError) return fail(dbError);
    }
    setSaving(false);
    onSaved(changedPrices);
  }

  const priceSection = (group) => (
    <section key={group.title} aria-label={group.title} className={CARD}>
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
                className={`${INPUT} h-10 w-20 text-right font-mono`}
              />
              <span className="w-16 text-zinc-500">{item.unit}</span>
            </span>
          </label>
        ))}
      </div>
    </section>
  );

  return (
    <form onSubmit={handleSave} noValidate className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-zinc-100">Cennik</h2>
          <p className="text-xs text-zinc-400">
            Stawki netto, po których liczy Kalkulator, i opisy do wiadomości dla klienta. Zmiana dotyczy nowych
            wycen, zapisanych zamówień nie rusza.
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

      {PRICE_GROUPS.filter((group) => group.top).map(priceSection)}

      {GROUPS.map((group) => (
        <section key={group.key} aria-label={group.title} className={CARD}>
          <h3 className="text-sm font-bold text-brand-400">{group.title}</h3>
          <div className="divide-y divide-zinc-800">
            {rows
              .filter((row) => row.grupa === group.key)
              .map((row) => (
                <TypeRow
                  key={row.key}
                  row={row}
                  group={group}
                  onChange={(patch) => update(row.key, patch)}
                  onRemove={() => remove(row)}
                />
              ))}
          </div>
          <button
            type="button"
            onClick={() => add(group.key)}
            className="mt-2 w-full rounded-lg border border-dashed border-brand-500/50 py-2.5 text-xs font-semibold text-brand-400"
          >
            + {group.add}
          </button>
        </section>
      ))}

      {PRICE_GROUPS.filter((group) => !group.top).map(priceSection)}

      <div className="sticky bottom-3 space-y-2">
        {error && (
          <p role="alert" className="rounded-lg border border-red-500/40 bg-zinc-950 px-3 py-2 text-xs text-red-300">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={saving || !changes}
          className="w-full rounded-lg bg-brand-500 hover:bg-brand-600 py-3 text-sm font-semibold text-zinc-950 shadow-lg disabled:bg-zinc-800 disabled:text-zinc-500"
        >
          {saving ? 'Zapisuję…' : changes ? `Zapisz cennik (zmian: ${changes})` : 'Zapisz cennik'}
        </button>
      </div>
    </form>
  );
}

function TypeRow({ row, group, onChange, onRemove }) {
  if (row.removed) {
    return (
      <div className="flex items-center justify-between gap-3 py-3 text-xs text-zinc-500">
        <span className="line-through">{row.nazwa}</span>
        <button type="button" onClick={() => onChange({ removed: false })} className="px-2 py-2 text-zinc-200">
          Przywróć
        </button>
      </div>
    );
  }
  const name = row.nazwa || 'nowy rodzaj';
  return (
    <div className="space-y-2 py-3">
      <input
        aria-label="Nazwa rodzaju"
        placeholder={group.example}
        value={row.nazwa}
        autoFocus={!row.saved}
        onChange={(e) => onChange({ nazwa: e.target.value })}
        className={`${INPUT} h-10 w-full`}
      />
      <div className="flex items-center gap-2 text-xs">
        <input
          type="text"
          inputMode="decimal"
          aria-label={`Stawka: ${name}`}
          value={row.stawka}
          onChange={(e) => onChange({ stawka: e.target.value })}
          className={`${INPUT} h-10 w-24 text-right font-mono`}
        />
        <span className="text-zinc-500">{group.unit}</span>
        <button
          type="button"
          aria-expanded={Boolean(row.open)}
          onClick={() => onChange({ open: !row.open })}
          className="ml-auto px-2 py-2 text-zinc-300"
        >
          Opis {row.open ? '▴' : '▾'}
        </button>
        <button type="button" aria-label={`Usuń: ${name}`} onClick={onRemove} className="px-2 py-2 text-red-300">
          Usuń
        </button>
      </div>
      {row.open && (
        <textarea
          aria-label={`Opis: ${name}`}
          rows={3}
          value={row.opis}
          placeholder="Opis do wiadomości dla klienta. Każda linia to osobny punkt."
          onChange={(e) => onChange({ opis: e.target.value })}
          className={`${INPUT} w-full py-2`}
        />
      )}
    </div>
  );
}
