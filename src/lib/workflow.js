export const ROLES = {
  BIURO: 'biuro',
  WLASCICIEL: 'wlasciciel',
  WSPOLNIK: 'wspolnik',
  ADMIN: 'admin',
};

export const ROLE_LABELS = {
  biuro: 'Biuro',
  wlasciciel: 'Właściciel',
  wspolnik: 'Wspólnik',
  admin: 'Administrator',
};

export function normalizeRole(role) {
  if (!role) return null;
  const key = String(role).trim().toLowerCase();
  const map = {
    biuro: ROLES.BIURO,
    wlasciciel: ROLES.WLASCICIEL,
    'właściciel': ROLES.WLASCICIEL,
    wspolnik: ROLES.WSPOLNIK,
    'wspólnik': ROLES.WSPOLNIK,
    stal: ROLES.WSPOLNIK,
    drewno: ROLES.WSPOLNIK,
    admin: ROLES.ADMIN,
    administrator: ROLES.ADMIN,
  };
  return map[key] || null;
}

export const ORDER_STAGES = [
  { key: 'wycena', label: 'Wycena', shortLabel: 'Wycena' },
  { key: 'oczekuje_na_akceptacje', label: 'Oczekuje na akceptację', shortLabel: 'Akceptacja' },
  { key: 'pomiary', label: 'Pomiary', shortLabel: 'Pomiary' },
  { key: 'projektowanie', label: 'Projektowanie', shortLabel: 'Projekt' },
  { key: 'zamowienie_materialow', label: 'Zamówienie materiałów', shortLabel: 'Materiały' },
  { key: 'produkcja', label: 'Produkcja', shortLabel: 'Produkcja' },
  { key: 'malarnia', label: 'Malarnia', shortLabel: 'Malarnia' },
  { key: 'montaz', label: 'Montaż', shortLabel: 'Montaż' },
];

// etap po montażu: zamówienie trafia do folderu „Zrealizowane”
export const DONE_STAGE = 'zakonczone';

export function isOrderDone(order) {
  return order?.current_stage === DONE_STAGE;
}

export function stageLabel(key, short = false) {
  if (key === DONE_STAGE) return 'Zrealizowane';
  const stage = ORDER_STAGES.find((s) => s.key === key);
  return (short ? stage?.shortLabel : stage?.label) || key;
}

export const STAGE_TABS = [
  { key: 'all', label: 'Wszystkie' },
  { key: 'wycena', label: 'Wycena' },
  { key: 'oczekuje_na_akceptacje', label: 'Oczekuje na akceptację' },
  { key: 'pomiary', label: 'Pomiary' },
  { key: 'projektowanie', label: 'Projektowanie' },
  { key: 'zamowienie_materialow', label: 'Zamówienie materiałów' },
  { key: 'warsztat_spawalniczy', label: 'Warsztat spawalniczy' },
  { key: 'stolarnia', label: 'Stolarnia' },
  { key: 'malarnia', label: 'Malarnia' },
  { key: 'montaz', label: 'Montaż' },
];

export const PRODUCTION_TRACKS = {
  SPAWANIE: 'spawanie',
  SZLIFOWANIE: 'szlifowanie',
  STOLARNIA: 'stolarnia',
  MALARNIA: 'malarnia',
};

export const PRODUCTION_STATUSES = [
  { value: 'oczekuje', label: 'Oczekuje' },
  { value: 'w_trakcie', label: 'W trakcie' },
  { value: 'wstrzymane', label: 'Wstrzymane' },
  { value: 'gotowe', label: 'Gotowe' },
];

export const MATERIAL_STATUSES = [
  { value: 'do_zamowienia', label: 'Do zamówienia' },
  { value: 'zamowione', label: 'Zamówione' },
  { value: 'w_drodze', label: 'W drodze' },
  { value: 'dostarczone', label: 'Dostarczone' },
  { value: 'problem', label: 'Problem' },
];

export function canCreateOrder(role) {
  return Boolean(normalizeRole(role));
}

export function canAcceptQuote(role) {
  return Boolean(normalizeRole(role));
}

export function canAddComment(role) {
  return Boolean(normalizeRole(role));
}

export function canDeleteComment(role) {
  return normalizeRole(role) === ROLES.ADMIN;
}

export function canManageUsers(role) {
  return normalizeRole(role) === ROLES.ADMIN;
}

// musi zgadzać się z politykami storage `levelon-media`
export function canDeleteFile(role) {
  return [ROLES.ADMIN, ROLES.BIURO].includes(normalizeRole(role));
}

// kwotę netto i marżę w pojedynczej wycenie zmieniają tylko wspólnicy i administrator
export function canSetPrice(role) {
  return [ROLES.ADMIN, ROLES.WLASCICIEL, ROLES.WSPOLNIK].includes(normalizeRole(role));
}

// cennik (stawki, rodzaje, domyślną marżę) zmienia tylko administrator; tak samo w politykach RLS
export function canEditPriceList(role) {
  return normalizeRole(role) === ROLES.ADMIN;
}

// musi zgadzać się z politykami RLS tabeli `koszty`
export function canViewFinance(role) {
  return [ROLES.ADMIN, ROLES.WLASCICIEL, ROLES.WSPOLNIK].includes(normalizeRole(role));
}

// koszty zamówienia widzi i dopisuje każda rola (biuro bez kosztów firmowych z zakładki Finanse),
// biuro usuwa tylko własne wpisy — musi zgadzać się z politykami RLS tabeli `koszty`
export function canAddCost(role) {
  return Boolean(normalizeRole(role));
}

export function canDeleteCost(role, cost, userId) {
  return canViewFinance(role) || (normalizeRole(role) === ROLES.BIURO && cost.created_by === userId);
}

export function canEditStage(role, stageKey) {
  const r = normalizeRole(role);
  if (!r) return false;
  if (r === ROLES.ADMIN) return true;

  switch (stageKey) {
    case 'wycena':
    case 'oczekuje_na_akceptacje':
      return r === ROLES.BIURO;
    case 'pomiary':
    case 'projektowanie':
      return r === ROLES.WLASCICIEL || r === ROLES.WSPOLNIK;
    case 'zamowienie_materialow':
      return r === ROLES.BIURO || r === ROLES.WSPOLNIK;
    case 'malarnia':
      return r === ROLES.WLASCICIEL || r === ROLES.WSPOLNIK;
    case 'montaz':
      return r === ROLES.BIURO || r === ROLES.WSPOLNIK;
    case 'produkcja':
      return r === ROLES.WLASCICIEL || r === ROLES.WSPOLNIK;
    default:
      return false;
  }
}

export function canEditProductionTrack(role, track) {
  const r = normalizeRole(role);
  if (!r) return false;
  if (r === ROLES.ADMIN) return true;

  switch (track) {
    case PRODUCTION_TRACKS.SPAWANIE:
      return r === ROLES.WLASCICIEL;
    case PRODUCTION_TRACKS.SZLIFOWANIE:
      return r === ROLES.WSPOLNIK;
    case PRODUCTION_TRACKS.STOLARNIA:
    case PRODUCTION_TRACKS.MALARNIA:
      return r === ROLES.WLASCICIEL || r === ROLES.WSPOLNIK;
    default:
      return false;
  }
}

export function getStageEditorHint(stageKey, subTrack = null) {
  if (subTrack === PRODUCTION_TRACKS.SPAWANIE) {
    return 'Edycja: Właściciel · Podgląd: Wspólnik, Biuro';
  }
  if (subTrack === PRODUCTION_TRACKS.SZLIFOWANIE) {
    return 'Edycja: Wspólnik · Podgląd: Właściciel, Biuro';
  }
  if (subTrack === PRODUCTION_TRACKS.STOLARNIA || subTrack === PRODUCTION_TRACKS.MALARNIA) {
    return 'Edycja: Właściciel, Wspólnik · Podgląd: Biuro';
  }

  const hints = {
    wycena: 'Dodawanie i akceptacja: wszyscy · Edycja etapu: Biuro, Administrator · Kwota netto: Wspólnicy, Administrator',
    oczekuje_na_akceptacje: 'Akceptacja wyceny: wszyscy · Edycja: Biuro, Administrator',
    pomiary: 'Edycja: Właściciel, Wspólnik, Administrator',
    projektowanie: 'Akceptacja projektu i zegar 6 tyg.: Właściciel, Wspólnik, Administrator',
    zamowienie_materialow: 'Edycja: Biuro, Wspólnik, Administrator',
    produkcja: 'Warsztat spawalniczy (Spawanie / Szlifowanie) i Stolarnia równolegle',
    malarnia: 'Edycja: Właściciel, Wspólnik, Administrator',
    montaz: 'Termin montażu: Wspólnik, Biuro, Administrator',
  };
  return hints[stageKey] || 'Podgląd dla zespołu';
}

export function isOrderInTab(order, tracksByOrderId, tabKey) {
  if (!order) return true;
  // zakończone są tylko w swoim folderze, nie w zakładkach etapów
  if (isOrderDone(order)) return false;
  if (tabKey === 'all') return true;
  const tracks = tracksByOrderId?.[order.id] || [];

  if (tabKey === 'warsztat_spawalniczy') {
    const sp = tracks.find((t) => t.track === PRODUCTION_TRACKS.SPAWANIE);
    const sz = tracks.find((t) => t.track === PRODUCTION_TRACKS.SZLIFOWANIE);
    const activeWeld =
      (sp && sp.status !== 'gotowe' && sp.status !== 'oczekuje') ||
      (sz && sz.status !== 'gotowe' && sz.status !== 'oczekuje');
    return (
      order.current_stage === 'produkcja' ||
      activeWeld ||
      (sp?.status === 'w_trakcie' || sz?.status === 'w_trakcie')
    );
  }

  if (tabKey === 'stolarnia') {
    const st = tracks.find((t) => t.track === PRODUCTION_TRACKS.STOLARNIA);
    return (
      order.current_stage === 'produkcja' ||
      (st && st.status !== 'oczekuje')
    );
  }

  if (tabKey === 'malarnia') {
    const mal = tracks.find((t) => t.track === PRODUCTION_TRACKS.MALARNIA);
    return order.current_stage === 'malarnia' || (mal && mal.status === 'w_trakcie');
  }

  return order.current_stage === tabKey;
}

export function computeSixWeekClock(order, now = new Date()) {
  if (isOrderDone(order)) {
    return { active: false, label: 'Realizacja zakończona', daysRemaining: null, isOverdue: false };
  }

  const deadlineStr = order?.target_6w_deadline;
  if (!order?.project_client_approved_at || !deadlineStr) {
    return {
      active: false,
      label: 'Oczekuje na akceptację projektu przez inwestora',
      daysRemaining: null,
      isOverdue: false,
    };
  }

  const deadline = new Date(`${deadlineStr}T23:59:59`);
  const diffMs = deadline.getTime() - now.getTime();
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const isOverdue = daysRemaining < 0;

  return {
    active: true,
    deadlineDate: deadlineStr,
    daysRemaining,
    isOverdue,
    label: isOverdue
      ? `Po terminie 6 tyg. (${Math.abs(daysRemaining)} dni)`
      : `Zegar 6 tyg.: ${daysRemaining} dni do ${deadlineStr}`,
  };
}

export function formatIsoWeek(dateInput) {
  if (!dateInput) return '';
  const date = new Date(`${dateInput}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export const PLACEHOLDER_CLIENT = 'Klient (do uzupełnienia)';

export function isOrderIncomplete(order) {
  return !order?.client_name || order.client_name === PLACEHOLDER_CLIENT || !order.city || !order.address;
}

// usuwać można tylko przed akceptacją wyceny
export function canDeleteOrder(order) {
  return ['wycena', 'oczekuje_na_akceptacje'].includes(order?.current_stage) && !order.quote_accepted_at;
}
