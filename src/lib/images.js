// Zmniejsza zdjęcia przed wysłaniem. Dłuższy bok 2560 px i JPEG 85% zostawiają
// czytelne napisy i wymiary, a plik jest zwykle kilka razy mniejszy.
const MAX_SIDE = 2560;
const QUALITY = 0.85;
const SMALL_ENOUGH = 1.2 * 1024 * 1024;
const THUMB_SIDE = 256;

export const isImageName = (name) => /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(name);

// "<zamówienie>/files/123_foto.jpg" -> "<zamówienie>/thumbs/files-123_foto.jpg"
export const thumbPath = (path) => path.replace(/\/(files|projects)\//, '/thumbs/$1-');

const isHeic = (file) => /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
const canShrink = (file) => /^image\/(jpeg|png|webp)$/i.test(file.type) || isHeic(file);

function toJpeg(img, scale, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // przezroczyste PNG nie mogą wyjść czarne
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

// Mały JPEG na listę plików, żeby telefon nie pobierał tam całych zdjęć.
export async function makeThumbnail(file) {
  if (!canShrink(file)) return null;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, THUMB_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    return await toJpeg(img, scale, 0.75);
  } catch {
    return null; // bez miniaturki lista pokaże oryginał
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function shrinkImage(file) {
  if (!canShrink(file)) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // obrót z EXIF przeglądarka uwzględnia sama
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && file.size < SMALL_ENOUGH && !isHeic(file)) return file;
    const blob = await toJpeg(img, scale, QUALITY);
    // HEIC zamieniamy zawsze, bo Windows często go nie otwiera
    if (!blob || (!isHeic(file) && blob.size > file.size * 0.8)) return file;
    return new File([blob], `${file.name.replace(/\.[^.]*$/, '')}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file; // przeglądarka nie umie odczytać — wysyłamy oryginał
  } finally {
    URL.revokeObjectURL(url);
  }
}
