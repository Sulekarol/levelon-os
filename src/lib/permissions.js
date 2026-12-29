export const ROLES = {
  ADMIN: 'admin',
  BIURO: 'biuro',
  STAL: 'stal',
  DREWNO: 'drewno',
};

export const ROLE_LABELS = {
  admin: 'Administrator',
  biuro: 'Biuro',
  stal: 'Wspólnik — stal',
  drewno: 'Wspólnik — drewno',
};

export const PHOTO_CATEGORIES = [
  'całe pomieszczenie',
  'początek schodów',
  'koniec schodów',
  'otwór w stropie',
  'pomiar',
  'inne',
];

export const ACCEPTED_PHOTO_MIME = [
  'image/jpeg',
  'image/png',
  'image/heic',
  'image/heif',
];

export function canAccessAdminSettings(role) {
  return role === ROLES.ADMIN;
}

export function canEditSection(role, section) {
  if (!role) return false;
  if (role === ROLES.ADMIN) return true;
  if (role === ROLES.BIURO) {
    return ['basic', 'dimensions', 'pricing', 'photos', 'files', 'notes'].includes(section);
  }
  if (role === ROLES.STAL) {
    return ['steel', 'photos', 'notes'].includes(section);
  }
  if (role === ROLES.DREWNO) {
    return ['wood', 'photos', 'notes'].includes(section);
  }
  return false;
}

export function canDeletePhoto(role) {
  return role === ROLES.ADMIN || role === ROLES.BIURO;
}

export function getLockReason(section) {
  const map = {
    basic: 'Tylko do odczytu — sekcję Podstawowe edytuje Biuro lub Administrator.',
    dimensions: 'Tylko do odczytu — wymiary i projekt edytuje Biuro lub Administrator.',
    pricing: 'Tylko do odczytu — wycenę i płatności edytuje Biuro lub Administrator.',
    steel: 'Tylko do odczytu — część stalową edytuje Wspólnik (stal) lub Administrator.',
    wood: 'Tylko do odczytu — część drewnianą edytuje Wspólnik (drewno) lub Administrator.',
    files: 'Tylko do odczytu — dokumenty edytuje Biuro lub Administrator.',
  };
  return map[section] || 'Tylko do odczytu dla Twojej roli.';
}

export function validatePhonePL(phone) {
  if (!phone || !String(phone).trim()) return true;
  const cleaned = String(phone).replace(/[\s()-]/g, '');
  return /^(\+48)?\d{9}$/.test(cleaned);
}

export function validatePositiveNumber(value, { allowZero = true } = {}) {
  if (value === '' || value === null || value === undefined) return true;
  const num = Number(value);
  if (!Number.isFinite(num)) return false;
  return allowZero ? num >= 0 : num > 0;
}
