export const MIN_CELEBRATION_ADVANCE_DAYS = 7;

export const CELEBRATION_DAY_RULES = {
  5: { label: 'Viernes', start: '10:00', end: '22:00', startMin: 10 * 60, endMin: 22 * 60, rangeLabel: 'Todo el día (10:00 a 22:00)' },
  6: { label: 'Sábado', start: '14:00', end: '23:00', startMin: 14 * 60, endMin: 23 * 60, rangeLabel: 'Tarde / Noche (14:00 a 23:00)' },
  0: { label: 'Domingo', start: '14:00', end: '22:00', startMin: 14 * 60, endMin: 22 * 60, rangeLabel: 'Tarde / Noche (14:00 a 22:00)' },
  1: { label: 'Lunes', start: '14:00', end: '22:00', startMin: 14 * 60, endMin: 22 * 60, rangeLabel: 'Tarde / Noche (14:00 a 22:00)' },
};

export function toIsoLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMinCelebrationDateIso(now = new Date()) {
  const minDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + MIN_CELEBRATION_ADVANCE_DAYS);
  return toIsoLocalDate(minDate);
}

export function parseTimeToMinutes(timeStr) {
  const match = String(timeStr || '').trim().match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function validateCelebrationDateTime(dateIso, timeStr, now = new Date()) {
  const match = String(dateIso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return { ok: false, code: 'INVALID_FORMAT', error: 'Indicá una fecha válida para la celebración.' };
  }

  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const parsed = new Date(y, m - 1, d);
  if (parsed.getFullYear() !== y || parsed.getMonth() !== m - 1 || parsed.getDate() !== d) {
    return { ok: false, code: 'INVALID_FORMAT', error: 'La fecha seleccionada no es válida.' };
  }

  const minIso = getMinCelebrationDateIso(now);
  if (dateIso < minIso) {
    return {
      ok: false,
      code: 'TOO_SOON',
      error: 'Las celebraciones se reservan con mínimo 1 semana de anticipación',
    };
  }

  const dayOfWeek = parsed.getDay();
  const rule = CELEBRATION_DAY_RULES[dayOfWeek];
  if (!rule) {
    return {
      ok: false,
      code: 'INVALID_DAY',
      error: 'Las celebraciones solo se realizan Viernes, Sábado, Domingo y Lunes',
    };
  }

  const mins = parseTimeToMinutes(timeStr);
  if (mins === null || mins < rule.startMin || mins > rule.endMin) {
    return {
      ok: false,
      code: 'INVALID_TIME',
      error:
        dayOfWeek === 5
          ? 'Para ese día solo hay disponibilidad de 10:00 a 22:00'
          : 'Para ese día solo hay disponibilidad en tarde/noche',
    };
  }

  return { ok: true, rule };
}
