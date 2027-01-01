import { useState } from 'react';

const BOX = 'h-16 w-16 shrink-0 rounded-md bg-zinc-800';

// Zdjęcie jako miniaturka, a inne pliki jako kafelek z rozszerzeniem (PDF, XLSX…).
export function FileThumb({ name, url }) {
  const [failedUrl, setFailedUrl] = useState(null);

  if (url && url !== failedUrl) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailedUrl(url)}
        className={`${BOX} object-cover`}
      />
    );
  }
  const extension = name.includes('.') ? name.split('.').pop().slice(0, 4).toUpperCase() : 'PLIK';
  return (
    <span className={`${BOX} flex items-center justify-center text-[11px] font-bold text-zinc-400`}>
      {extension}
    </span>
  );
}
