import { useState } from 'react';

// gotowa wiadomość dla klienta: powstaje sama z danych kalkulatora, można ją poprawić przed wysłaniem
export function QuoteMessage({ text, onToast }) {
  const [edited, setEdited] = useState(null); // { text, base } po ręcznej poprawce
  const value = edited ? edited.text : text;
  const stale = edited && edited.base !== text;

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      onToast('Skopiowano wiadomość.');
    } catch {
      onToast('Nie udało się skopiować. Zaznacz tekst i skopiuj ręcznie.');
    }
  }

  async function share() {
    try {
      await navigator.share({ text: value });
    } catch {
      // zamknięte okno udostępniania to nie błąd
    }
  }

  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-zinc-100">Wiadomość dla klienta</h3>
        <p className="text-xs text-zinc-400">Powstaje z danych powyżej. Przed wysłaniem możesz ją poprawić.</p>
      </div>

      {edited && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-yellow-200">
          <span>{stale ? 'Dane w kalkulatorze się zmieniły, a tekst był poprawiany ręcznie.' : 'Tekst poprawiony ręcznie.'}</span>
          <button type="button" onClick={() => setEdited(null)} className="rounded-lg border border-zinc-700 px-3 py-2 text-zinc-200">
            Wygeneruj od nowa
          </button>
        </div>
      )}

      <textarea
        aria-label="Wiadomość dla klienta"
        rows={18}
        value={value}
        onChange={(e) => setEdited({ text: e.target.value, base: edited ? edited.base : text })}
        className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base sm:text-sm leading-relaxed text-zinc-100"
      />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={copy}
          className="flex-1 rounded-lg bg-brand-500 hover:bg-brand-600 py-3 text-sm font-semibold text-zinc-950"
        >
          Kopiuj wiadomość
        </button>
        {typeof navigator.share === 'function' && (
          <button
            type="button"
            onClick={share}
            className="rounded-lg border border-brand-500/60 px-4 py-3 text-sm font-semibold text-brand-400"
          >
            Udostępnij
          </button>
        )}
      </div>
    </section>
  );
}
