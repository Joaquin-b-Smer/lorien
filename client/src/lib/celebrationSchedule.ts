export const MIN_CELEBRATION_ADVANCE_DAYS = 7;

export interface CelebrationDayRule {
  dayOfWeek: number;
  label: string;
  start: string;
  end: string;
  startMin: number;
  endMin: number;
  rangeLabel: string;
  quickSlots: string[];
}

export const CELEBRATION_DAY_RULES: Record<number, CelebrationDayRule> = {
  5: {
    dayOfWeek: 5,
    label: 'Viernes',
    start: '10:00',
    end: '22:00',
    startMin: 10 * 60,
    endMin: 22 * 60,
    rangeLabel: 'Todo el día (10:00 a 22:00 hs)',
    quickSlots: ['10:00', '11:30', '14:00', '16:00', '18:00', '20:00', '22:00'],
  },
  6: {
    dayOfWeek: 6,
    label: 'Sábado',
    start: '14:00',
    end: '23:00',
    startMin: 14 * 60,
    endMin: 23 * 60,
    rangeLabel: 'Solo tarde / noche (14:00 a 23:00 hs)',
    quickSlots: ['14:00', '15:30', '17:00', '18:30', '20:00', '21:30', '23:00'],
  },
  0: {
    dayOfWeek: 0,
    label: 'Domingo',
    start: '14:00',
    end: '22:00',
    startMin: 14 * 60,
    endMin: 22 * 60,
    rangeLabel: 'Solo tarde / noche (14:00 a 22:00 hs)',
    quickSlots: ['14:00', '15:30', '17:00', '18:30', '20:00', '22:00'],
  },
  1: {
    dayOfWeek: 1,
    label: 'Lunes',
    start: '14:00',
    end: '22:00',
    startMin: 14 * 60,
    endMin: 22 * 60,
    rangeLabel: 'Solo tarde / noche (14:00 a 22:00 hs)',
    quickSlots: ['14:00', '15:30', '17:00', '18:30', '20:00', '22:00'],
  },
};

export function toIsoLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMinCelebrationDateIso(now = new Date()): string {
  const minDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + MIN_CELEBRATION_ADVANCE_DAYS
  );
  return toIsoLocalDate(minDate);
}

export function getNextValidCelebrationDateIso(now = new Date()): string {
  const cursor = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + MIN_CELEBRATION_ADVANCE_DAYS
  );
  for (let i = 0; i < 14; i++) {
    if (CELEBRATION_DAY_RULES[cursor.getDay()]) {
      return toIsoLocalDate(cursor);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return toIsoLocalDate(cursor);
}

export function getRuleForIsoDate(dateIso: string): CelebrationDayRule | null {
  const match = String(dateIso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return CELEBRATION_DAY_RULES[d.getDay()] || null;
}

export function isCelebrationDateAllowed(
  dateIso: string,
  now = new Date()
): { allowed: boolean; reason?: 'TOO_SOON' | 'INVALID_DAY'; message?: string } {
  const minIso = getMinCelebrationDateIso(now);
  if (dateIso < minIso) {
    return {
      allowed: false,
      reason: 'TOO_SOON',
      message: 'Las celebraciones se reservan con mínimo 1 semana de anticipación',
    };
  }
  const rule = getRuleForIsoDate(dateIso);
  if (!rule) {
    return {
      allowed: false,
      reason: 'INVALID_DAY',
      message: 'Las celebraciones solo se realizan Viernes, Sábado, Domingo y Lunes',
    };
  }
  return { allowed: true };
}

export function validateCelebrationDateTime(
  dateIso: string,
  timeStr: string,
  now = new Date()
): { ok: boolean; error?: string; rule?: CelebrationDayRule } {
  const dateCheck = isCelebrationDateAllowed(dateIso, now);
  if (!dateCheck.allowed) {
    return { ok: false, error: dateCheck.message };
  }

  const rule = getRuleForIsoDate(dateIso)!;
  const match = String(timeStr || '').trim().match(/^(\d{2}):(\d{2})$/);
  if (!match) {
    return { ok: false, error: 'Para ese día solo hay disponibilidad en tarde/noche' };
  }
  const mins = Number(match[1]) * 60 + Number(match[2]);
  if (mins < rule.startMin || mins > rule.endMin) {
    return {
      ok: false,
      error:
        rule.dayOfWeek === 5
          ? 'Para ese día solo hay disponibilidad de 10:00 a 22:00'
          : 'Para ese día solo hay disponibilidad en tarde/noche',
    };
  }

  return { ok: true, rule };
}
