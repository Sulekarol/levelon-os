import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import { isImageName, thumbPath } from './images';

const LIFETIME = 3600;
const cache = new Map(); // ścieżka -> { url, until }

// Podpisane linki do miniaturek (oryginał, gdy miniaturki brak). Zapamiętane na czas
// sesji, żeby telefon nie pobierał tych samych obrazków przy każdym otwarciu karty.
export function useThumbUrls(paths) {
  const [urls, setUrls] = useState({});
  const key = paths.filter(isImageName).join('\n');

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    const images = key.split('\n');
    (async () => {
      const now = Date.now();
      const missing = images
        .flatMap((path) => [thumbPath(path), path])
        .filter((path) => !(cache.get(path)?.until > now));
      if (missing.length) {
        const { data } = await supabase.storage.from('levelon-media').createSignedUrls(missing, LIFETIME);
        for (const item of data || []) {
          if (item.signedUrl) {
            cache.set(item.path, { url: item.signedUrl, until: now + (LIFETIME - 300) * 1000 });
          }
        }
      }
      if (!active) return;
      setUrls(
        Object.fromEntries(
          images.map((path) => [path, cache.get(thumbPath(path))?.url || cache.get(path)?.url])
        )
      );
    })();
    return () => {
      active = false;
    };
  }, [key]);

  return urls;
}
