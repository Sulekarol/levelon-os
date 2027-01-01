// Wiadomość dla klienta ze wstępną wyceną, w stylu firmowym LEVELON.

// odmiana nazw startowych rodzajów; po zmianie nazwy (i dla własnych) działa forma ogólna
const FORMS = {
  jesion: ['Jesion', 'Stopnie jesionowe', 'stopniami jesionowymi'],
  dab_rustykalny: ['Dąb rustykalny', 'Stopnie dębowe rustykalne', 'stopniami dębowymi rustykalnymi'],
  dab_aa: ['Dąb klasa AA', 'Stopnie dębowe klasy AA', 'stopniami dębowymi klasy AA'],
  pionowe: ['Balustrada pionowa (pręty/profile)', 'Balustrady pionowe', 'balustradami pionowymi'],
  poziome: ['Balustrada pozioma (linki/profile)', 'Balustrady poziome', 'balustradami poziomymi'],
  szklo: ['Balustrada całoszklana', 'Balustrady szklane', 'balustradami szklanymi'],
};

const lowerFirst = (text) => text.charAt(0).toLocaleLowerCase('pl') + text.slice(1);

function forms(type, fallback) {
  const known = FORMS[type.kod];
  return known && known[0] === type.nazwa ? { title: known[1], with: known[2] } : fallback(type.nazwa);
}

const woodForms = (wood) =>
  forms(wood, (name) => ({ title: `Stopnie: ${name}`, with: `stopniami drewnianymi (${name})` }));

const balustradeForms = (balustrade) =>
  forms(balustrade, (name) =>
    /^balustrad/i.test(name)
      ? { title: name, with: 'balustradami' }
      : { title: `Balustrady typu ${lowerFirst(name)}`, with: `balustradami typu ${lowerFirst(name)}` }
  );

const number = (value) => value.toLocaleString('pl-PL', { useGrouping: 'always' });
const zl = (value) => `${number(value)} zł`;
const range = (from, to) => (to > from ? `${number(from)}–${zl(to)}` : zl(from));
const bullets = (text) =>
  String(text || '')
    .split('\n')
    .map((line) => line.replace(/^\s*[*•–-]\s*/, '').trim())
    .filter(Boolean)
    .map((line) => `* ${line}`);

function intro(items) {
  if (!items.length) return 'Przesyłam wstępną wycenę wykonania schodów.';
  const list = items.length > 1 ? `${items.slice(0, -1).join(', ')} oraz ${items.at(-1)}` : items[0];
  return `Przesyłam wstępną wycenę wykonania schodów wraz ${list.startsWith('st') ? 'ze' : 'z'} ${list}.`;
}

// quote = wynik calculateQuote
export function buildQuoteMessage(quote) {
  const { structure, wood, balustrade, split } = quote;
  const hasBalustrade = Boolean(balustrade) && (quote.meters > 0 || quote.upperFrom > 0);
  const sections = [];
  const summary = [['Konstrukcja stalowa', zl(split.structure)]];

  sections.push([
    `Konstrukcja stalowa – ${zl(split.structure)} netto`,
    ...bullets(structure?.opis),
    '* Konstrukcja dopasowana indywidualnie do miejsca realizacji.',
    `* ${quote.coating.text}`,
    quote.includeAssembly ? '* Cena obejmuje montaż i transport.' : '* Cena nie obejmuje montażu.',
  ]);

  if (wood) {
    sections.push([`${woodForms(wood).title} – ${zl(split.wood)} netto`, ...bullets(wood.opis)]);
    const glass = hasBalustrade && balustrade.kod === 'szklo';
    summary.push([glass ? 'Stopnie wraz z maskownicami rotuli' : 'Stopnie drewniane', zl(split.wood)]);
  }

  if (hasBalustrade) {
    const lines = [balustradeForms(balustrade).title, ...bullets(balustrade.opis)];
    lines.push(`* Cena za metr bieżący – ${zl(split.perMeter)} netto.`);
    if (quote.meters > 0) {
      lines.push(`* Balustrada na schodach – około ${number(quote.meters)} mb (szacunkowo) – ${zl(split.stairs)} netto`);
      summary.push(['Balustrada schody', zl(split.stairs)]);
    }
    if (quote.upperFrom > 0) {
      lines.push(
        `* Balustrada zabezpieczająca otwór schodowy na piętrze (tzw. ogródek) – ${range(split.upper, split.upperTo)} netto – do doprecyzowania na pomiarach`
      );
      summary.push(['Balustrada piętro', range(split.upper, split.upperTo)]);
    }
    sections.push(lines);
  }

  if (quote.led) {
    sections.push([`Oświetlenie LED – ${zl(split.led)} netto`, '* Podświetlenie LED schodów.']);
    summary.push(['Oświetlenie LED', zl(split.led)]);
  }

  sections.push([
    'Projekt i wizualizacja',
    'Przed rozpoczęciem prac przygotujemy projekt oraz wizualizację schodów, które zostaną przekazane inwestorowi do wglądu i naniesienia ewentualnych poprawek.',
    'Do etapu produkcji przystąpimy dopiero po ostatecznej akceptacji projektu przez inwestora.',
  ]);

  const included = [
    wood && woodForms(wood).with,
    hasBalustrade && balustradeForms(balustrade).with,
    quote.led && 'oświetleniem LED',
  ].filter(Boolean);

  return [
    'Dzień dobry,',
    '',
    intro(included),
    '',
    ...sections.flatMap(([title, ...lines], i) => [`${i + 1}. ${title}`, ...lines, '']),
    'Podsumowanie kosztów realizacji:',
    ...summary.map(([name, price]) => `${name} – ${price} netto`),
    `Łącznie – ${range(quote.netTotal, quote.netTotalTo)} netto`,
    '',
    'Powyższa wycena ma charakter wstępny i zostanie potwierdzona po wykonaniu dokładnych pomiarów na miejscu realizacji oraz ustaleniu wszystkich szczegółów technicznych i wariantów wykończenia.',
    'W razie wszelkich pytań pozostaję do dyspozycji.',
    '',
    'Pozdrawiam serdecznie, LEVELON – Wyższy poziom schodów.',
  ].join('\n');
}
