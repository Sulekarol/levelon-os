import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';

const LAST_KEY = 'levelon-ostatnia-kopia';

function readLast() {
  try {
    return localStorage.getItem(LAST_KEY) || '';
  } catch {
    return '';
  }
}

const size = (bytes) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;

export function BackupCard() {
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [last, setLast] = useState(readLast);

  useEffect(() => () => result && URL.revokeObjectURL(result.url), [result]);

  async function prepare() {
    setError('');
    setResult(null);
    setProgress('Zaczynam…');
    try {
      // biblioteka do ZIP ładuje się dopiero, gdy ktoś robi kopię
      const { buildBackup } = await import('../lib/backup');
      const out = await buildBackup(supabase, setProgress);
      setResult({ ...out, url: URL.createObjectURL(out.blob) });
    } catch (e) {
      setError(`Kopia nie powstała: ${e.message}`);
    }
    setProgress('');
  }

  function remember() {
    const today = new Date().toLocaleDateString('pl-PL');
    try {
      localStorage.setItem(LAST_KEY, today);
    } catch {
      // bez zapisu — pokażemy datę do zamknięcia strony
    }
    setLast(today);
  }

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
      <div>
        <h2 className="text-sm font-bold text-zinc-100">Kopia zapasowa</h2>
        <p className="mt-1 text-xs text-zinc-400">
          Zamówienia, koszty, zdjęcia i pliki w jednym pliku ZIP. Pobieraj np. raz w tygodniu.
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          {last ? `Ostatnia na tym urządzeniu: ${last}` : 'Na tym urządzeniu jeszcze nie pobierano.'}
        </p>
      </div>

      {result ? (
        <div className="space-y-2">
          <a
            href={result.url}
            download={result.fileName}
            onClick={remember}
            className="block text-center rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-zinc-950"
          >
            Zapisz plik ({size(result.blob.size)})
          </a>
          {result.failed > 0 && (
            <p className="text-xs text-red-300">
              Nie pobrały się wszystkie pliki (brakuje: {result.failed}). Lista jest w CZYTAJ.txt — spróbuj jeszcze raz.
            </p>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={prepare}
          disabled={Boolean(progress)}
          className="w-full rounded-lg border border-brand-500/50 px-4 py-2.5 text-sm text-brand-300 disabled:opacity-60"
        >
          {progress || 'Pobierz kopię'}
        </button>
      )}
      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
