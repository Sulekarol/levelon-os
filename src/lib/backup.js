// Kopia zapasowa: wszystkie tabele i pliki w jednym ZIP-ie.
// Czyta z uprawnieniami zalogowanej osoby (RLS), więc pełna jest u administratora.
import { strToU8, zipSync } from 'fflate';
import { buildXlsx } from './xlsx';
import { PRICE_GROUPS } from './pricing';
import { MATERIAL_STATUSES, PRODUCTION_STATUSES, ROLE_LABELS, stageLabel } from './workflow';

const BUCKET = 'levelon-media';

// nowa tabela w bazie musi trafić na tę listę (kolejność = kolejność arkuszy)
const TABLES = [
  ['zamowienia', 'Zamówienia'],
  ['klienci', 'Klienci'],
  ['koszty', 'Koszty'],
  ['cennik', 'Cennik'],
  ['rodzaje', 'Rodzaje'],
  ['materialy_zamowienia', 'Materiały'],
  ['produkcja_etapy', 'Produkcja'],
  ['komentarze_etapu', 'Komentarze'],
  ['zmiany_terminow', 'Zmiany terminów'],
  ['historia_zmian', 'Historia zmian'],
  ['wersje_projektu', 'Wersje projektu'],
  ['user_roles', 'Użytkownicy'],
];

const NAMES = {
  order_number: 'Nr zamówienia', client_name: 'Klient', client_phone: 'Telefon', client_email: 'E-mail klienta',
  city: 'Miejscowość', address: 'Adres', structure_type: 'Konstrukcja', current_stage: 'Etap',
  stage_status: 'Status etapu', quote_status: 'Status wyceny', quote_amount_net: 'Kwota netto',
  quote_vat_rate: 'VAT %', scope_summary: 'Zakres', installation_date: 'Data montażu',
  installation_week: 'Tydzień montażu', completed_at: 'Zakończono', created_at: 'Utworzono',
  updated_at: 'Zmieniono', zamowienie_id: 'Zamówienie', created_by: 'Dodał', changed_by: 'Zmienił',
  changed_by_email: 'Zmienił (e-mail)', updated_by: 'Ostatnio zmienił', responsible_user_id: 'Odpowiedzialny',
  amount_net: 'Kwota netto', amount_gross: 'Kwota brutto', cost_date: 'Data kosztu', category: 'Kategoria', description: 'Opis', notes: 'Uwagi',
  email: 'E-mail', phone: 'Telefon', name: 'Nazwa', role: 'Rola', is_active: 'Aktywny', full_name: 'Imię i nazwisko',
  display_name: 'Nazwa', klucz: 'Pozycja', wartosc: 'Stawka', grupa: 'Grupa', nazwa: 'Nazwa', stawka: 'Stawka', opis: 'Opis', kolejnosc: 'Kolejność', material_type: 'Materiał', quantity: 'Ilość', unit: 'Jednostka', supplier: 'Dostawca',
  status: 'Status', track: 'Tor', stage_key: 'Etap', field_name: 'Pole', old_value: 'Było', new_value: 'Jest',
  planned_delivery_date: 'Planowana dostawa', started_at: 'Rozpoczęto', finished_at: 'Skończono',
  target_date: 'Termin', coating_color: 'Kolor powłoki', coating_type: 'Rodzaj powłoki',
  measurement_data: 'Wymiary', measurement_notes: 'Uwagi z pomiaru', initial_notes: 'Notatki', title: 'Tytuł',
  deadline_date: 'Termin', target_6w_deadline: 'Termin 6 tygodni', quote_accepted_at: 'Wycena zaakceptowana',
  quote_accepted_by: 'Zaakceptował', project_sent_to_client_at: 'Projekt wysłany',
  project_client_approved_at: 'Projekt przyjęty przez klienta',
  project_approved_internally_at: 'Projekt zatwierdzony', project_approved_internally_by: 'Zatwierdził',
  body: 'Treść', seq_no: 'Nr', author_id: 'Autor', author_email: 'Autor (e-mail)', reason: 'Powód',
  schedule_type: 'Który termin', version_no: 'Wersja', file_name: 'Plik', storage_path: 'Ścieżka pliku',
  approved_by: 'Zatwierdził', approved_at: 'Zatwierdzono', sent_to_client_at: 'Wysłano do klienta',
  client_approved_at: 'Przyjęte przez klienta',
};
const FIRST = ['order_number', 'zamowienie_id', 'client_name', 'client_phone', 'city', 'address', 'current_stage', 'quote_amount_net'];
const HIDDEN = ['id', 'client_id', 'user_id', 'kod', 'material_id'];
const PEOPLE = ['created_by', 'changed_by', 'updated_by', 'responsible_user_id', 'author_id', 'quote_accepted_by', 'project_approved_internally_by', 'approved_by'];
// w Excelu polskie nazwy zamiast kluczy z bazy; dane.json zostaje bez zmian
const STATUSES = Object.fromEntries([...MATERIAL_STATUSES, ...PRODUCTION_STATUSES].map((s) => [s.value, s.label]));
const PRICE_NAMES = Object.fromEntries(
  PRICE_GROUPS.flatMap((g) => g.items.map((i) => [i.key, `${g.title}: ${i.label} (${i.unit})`]))
);
const ALREADY_PACKED = /\.(jpe?g|png|heic|heif|webp|gif|pdf|xlsx|docx|zip|mp4|mov)$/i;

const warsaw = (date) =>
  new Date(date).toLocaleString('sv-SE', {
    timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });

async function fetchTable(supabase, table) {
  const rows = [];
  for (;;) {
    // stronami: baza zwraca najwyżej 1000 wierszy na raz
    const { data, error } = await supabase.from(table).select('*').order('id').range(rows.length, rows.length + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (!data.length) return rows;
    rows.push(...data);
  }
}

async function listFiles(storage, prefix = '') {
  const paths = [];
  for (let offset = 0; ; ) {
    const { data, error } = await storage.list(prefix, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw new Error(`pliki: ${error.message}`);
    if (!data.length) return paths;
    offset += data.length;
    for (const entry of data) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) paths.push(...(await listFiles(storage, path))); // folder
      else if (entry.name !== '.emptyFolderPlaceholder') paths.push(path);
    }
  }
}

// "<id zamówienia>/files/1735_foto.jpg" -> "pliki/LVL-2027-0001/foto.jpg"
function zipName(path, orderNumbers, used) {
  const parts = path.split('/');
  const file = parts.pop().replace(/^\d{10,}_/, '');
  const [orderId, ...sub] = parts;
  const dirs = ['pliki', orderNumbers.get(orderId) || orderId, ...sub.filter((p) => p !== 'files').map((p) => (p === 'projects' ? 'projekty' : p))];
  let name = [...dirs.filter(Boolean), file].join('/');
  for (let n = 2; used.has(name); n++) {
    name = [...dirs.filter(Boolean), file.replace(/(\.[^.]*)?$/, ` (${n})$1`)].join('/');
  }
  used.add(name);
  return name;
}

function sheets(data, fileCount, now) {
  const people = new Map(data.user_roles.map((u) => [u.user_id, u.email]));
  const orders = new Map(data.zamowienia.map((o) => [o.id, o.order_number]));
  const cell = (col, v) => {
    if (v === null || v === undefined) return '';
    if (col === 'zamowienie_id') return orders.get(v) || v;
    if (col === 'current_stage' || col === 'stage_key') return stageLabel(v);
    if (col === 'status') return STATUSES[v] || v;
    if (col === 'klucz') return PRICE_NAMES[v] || v;
    if (col === 'stage_status') return String(v).replace(/_/g, ' ');
    if (col === 'role') return ROLE_LABELS[v] || v;
    if (PEOPLE.includes(col)) return people.get(v) || v;
    if (typeof v === 'boolean') return v ? 'tak' : 'nie';
    if (typeof v === 'object') return JSON.stringify(v);
    if (typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v)) return warsaw(v);
    return v;
  };
  const summary = [
    ['Kopia LEVELON OS', warsaw(now)],
    ...TABLES.map(([table, title]) => [title, data[table].length]),
    ['Zdjęcia i pliki', fileCount],
  ];
  return [
    { name: 'Podsumowanie', rows: summary },
    ...TABLES.filter(([table]) => data[table].length).map(([table, title]) => {
      const rank = (c) => (FIRST.includes(c) ? FIRST.indexOf(c) : FIRST.length);
      const cols = Object.keys(data[table][0]).filter((c) => !HIDDEN.includes(c)).sort((a, b) => rank(a) - rank(b));
      return {
        name: title,
        rows: [cols.map((c) => NAMES[c] || c), ...data[table].map((row) => cols.map((c) => cell(c, row[c])))],
      };
    }),
  ];
}

function readme(now, fileCount, failed) {
  return [
    `KOPIA ZAPASOWA LEVELON OS, ${warsaw(now)}`,
    '',
    'tabele.xlsx - do czytania (Excel, telefon)',
    'dane.json   - wszystkie dane w pełnej postaci (do odtworzenia)',
    fileCount ? 'pliki/      - zdjęcia i pliki z zamówień' : 'W aplikacji nie było zdjęć ani plików.',
    ...(failed.length ? ['', 'UWAGA, nie udało się pobrać:', ...failed] : []),
    '',
    'Haseł użytkowników w kopii nie ma. Lista użytkowników jest pełna tylko w kopii administratora.',
    'W środku są dane klientów: zapisz w bezpiecznym miejscu i nie wysyłaj dalej.',
  ].join('\r\n');
}

export async function buildBackup(supabase, onProgress = () => {}) {
  const data = {};
  for (const [i, [table]] of TABLES.entries()) {
    onProgress(`Pobieram dane (${i + 1}/${TABLES.length})…`);
    data[table] = await fetchTable(supabase, table);
  }

  const storage = supabase.storage.from(BUCKET);
  onProgress('Szukam zdjęć i plików…');
  // miniaturek nie pakujemy — to tylko pomniejszone kopie zdjęć
  const paths = (await listFiles(storage)).filter((p) => !p.includes('/thumbs/'));
  const orderNumbers = new Map(data.zamowienia.map((o) => [o.id, o.order_number]));
  const used = new Set();
  const failed = [];
  const entries = {};
  for (const [i, path] of paths.entries()) {
    onProgress(`Pobieram pliki (${i + 1}/${paths.length})…`);
    const { data: blob, error } = await storage.download(path);
    if (error) {
      failed.push(path);
      continue;
    }
    const name = zipName(path, orderNumbers, used);
    entries[name] = [new Uint8Array(await blob.arrayBuffer()), { level: ALREADY_PACKED.test(name) ? 0 : 6 }];
  }

  onProgress('Pakuję…');
  const now = new Date();
  entries['tabele.xlsx'] = [buildXlsx(sheets(data, paths.length, now)), { level: 0 }];
  entries['dane.json'] = strToU8(JSON.stringify({ exported_at: now.toISOString(), data, files: paths }, null, 1));
  entries['CZYTAJ.txt'] = strToU8(`\uFEFF${readme(now, paths.length, failed)}`);
  return {
    blob: new Blob([zipSync(entries)], { type: 'application/zip' }),
    fileName: `LEVELON-kopia-${warsaw(now).slice(0, 10)}.zip`,
    files: paths.length - failed.length,
    failed: failed.length,
  };
}
