import { useState } from 'react';
import { createPortal } from 'react-dom';
import { KeyRound, X } from 'lucide-react';
import { supabase } from '../supabaseClient';

const MIN_LENGTH = 8;
const inputClass =
  'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base sm:text-sm text-zinc-100';

function describeError(error) {
  if (error.code === 'invalid_credentials') return 'Obecne hasło jest nieprawidłowe.';
  if (error.code === 'same_password') return 'Nowe hasło musi być inne niż obecne.';
  if (error.code === 'weak_password') {
    return 'To hasło jest za słabe. Użyj dłuższego, z literami i cyframi.';
  }
  if (error.status === 429) return 'Za dużo prób. Odczekaj kilka minut i spróbuj ponownie.';
  return `Nie udało się zmienić hasła: ${error.message}`;
}

function PasswordDialog({ email, onClose, onChanged }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    if (next.length < MIN_LENGTH) {
      return setError(`Nowe hasło musi mieć co najmniej ${MIN_LENGTH} znaków.`);
    }
    if (next !== repeat) return setError('Nowe hasła nie są takie same.');
    if (next === current) return setError('Nowe hasło musi być inne niż obecne.');
    setError('');
    setBusy(true);

    // Ponowne logowanie sprawdza obecne hasło i daje świeżą sesję,
    // której Supabase może wymagać przy zmianie hasła.
    let { error: failed } = await supabase.auth.signInWithPassword({ email, password: current });
    if (!failed) {
      ({ error: failed } = await supabase.auth.updateUser({
        password: next,
        current_password: current,
      }));
    }
    if (failed) {
      setBusy(false);
      return setError(describeError(failed));
    }
    // Po zmianie hasła wylogowujemy to konto na pozostałych urządzeniach.
    await supabase.auth.signOut({ scope: 'others' });
    onChanged();
  }

  const fields = [
    { label: 'Obecne hasło', value: current, set: setCurrent, autoComplete: 'current-password' },
    { label: `Nowe hasło (min. ${MIN_LENGTH} znaków)`, value: next, set: setNext, autoComplete: 'new-password' },
    { label: 'Powtórz nowe hasło', value: repeat, set: setRepeat, autoComplete: 'new-password' },
  ];

  // Portal: nagłówek z rozmyciem tła nie może „złapać” okna w swoich granicach.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/75 p-4">
      <form
        onSubmit={save}
        role="dialog"
        aria-modal="true"
        aria-label="Zmiana hasła"
        className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-5 space-y-3 text-zinc-100"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Zmiana hasła</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Zamknij"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-zinc-400">Konto</span>
          <input
            type="email"
            autoComplete="username"
            value={email}
            readOnly
            className="w-full bg-transparent text-sm text-zinc-300 outline-none"
          />
        </label>

        {fields.map((field) => (
          <label key={field.label} className="block space-y-1 text-xs">
            <span className="text-zinc-400">{field.label}</span>
            <input
              type={visible ? 'text' : 'password'}
              required
              autoComplete={field.autoComplete}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={field.value}
              onChange={(e) => field.set(e.target.value)}
              className={inputClass}
            />
          </label>
        ))}

        <label className="flex items-center gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />
          Pokaż hasła
        </label>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-zinc-950 font-semibold py-2.5 text-sm"
        >
          {busy ? 'Zapisywanie...' : 'Zapisz nowe hasło'}
        </button>
      </form>
    </div>,
    document.body
  );
}

export function ChangePassword({ email, onChanged }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Zmień hasło"
        title="Zmień hasło"
        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 px-1.5 sm:px-2 py-1.5 text-zinc-300 hover:bg-zinc-900"
      >
        <KeyRound className="h-4 w-4" />
        <span className="hidden xl:inline">Zmień hasło</span>
      </button>
      {open && (
        <PasswordDialog
          email={email}
          onClose={() => setOpen(false)}
          onChanged={() => {
            setOpen(false);
            onChanged();
          }}
        />
      )}
    </>
  );
}
