import { useMemo, useState } from 'react';
import { AlertCircle, Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import {
  getMinCelebrationDateIso,
  getRuleForIsoDate,
  isCelebrationDateAllowed,
  validateCelebrationDateTime,
} from '../lib/celebrationSchedule';
import { formatLongDateES } from '../lib/format';

const WEEKDAYS = [
  { label: 'Lun', allowed: true },
  { label: 'Mar', allowed: false },
  { label: 'Mié', allowed: false },
  { label: 'Jue', allowed: false },
  { label: 'Vie', allowed: true },
  { label: 'Sáb', allowed: true },
  { label: 'Dom', allowed: true },
];

interface CelebrationDatePickerProps {
  selectedDate: string;
  selectedTime: string;
  onDateChange: (isoDate: string) => void;
  onTimeChange: (hhmm: string) => void;
}

export function CelebrationDatePicker({
  selectedDate,
  selectedTime,
  onDateChange,
  onTimeChange,
}: CelebrationDatePickerProps) {
  const [cursor, setCursor] = useState(() => {
    const [y, m] = (selectedDate || getMinCelebrationDateIso()).split('-').map(Number);
    return new Date(y || new Date().getFullYear(), (m || new Date().getMonth() + 1) - 1, 1);
  });
  const [disabledClickNotice, setDisabledClickNotice] = useState<string>('');

  const minDateIso = getMinCelebrationDateIso();
  const activeRule = getRuleForIsoDate(selectedDate);
  const validation = validateCelebrationDateTime(selectedDate, selectedTime);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const monthIndex = cursor.getMonth();
    const firstDay = new Date(year, monthIndex, 1);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    const list: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      list.push({ iso: null, day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      list.push({ iso, day: d });
    }
    return list;
  }, [cursor]);

  const monthLabel = new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
  }).format(cursor);

  const canGoPrevMonth = useMemo(() => {
    const [minY, minM] = minDateIso.split('-').map(Number);
    const prevMonthLast = new Date(cursor.getFullYear(), cursor.getMonth(), 0);
    return (
      prevMonthLast.getFullYear() > minY ||
      (prevMonthLast.getFullYear() === minY && prevMonthLast.getMonth() + 1 >= minM)
    );
  }, [cursor, minDateIso]);

  return (
    <div className="space-y-4">
      <div className="grid gap-5 md:grid-cols-12">
        {/* Custom Monthly Calendar with Disabled Days */}
        <div className="rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] p-4 md:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              disabled={!canGoPrevMonth}
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
              className="rounded-full border border-[#DFDDD6] bg-white p-1.5 text-[#1F2726] transition hover:bg-[#E2F2EE] disabled:cursor-not-allowed disabled:opacity-35"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-display text-xl font-semibold capitalize text-[#1F2726]">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
              className="rounded-full border border-[#DFDDD6] bg-white p-1.5 text-[#1F2726] transition hover:bg-[#E2F2EE]"
              aria-label="Mes siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-[0.08em]">
            {WEEKDAYS.map((w) => (
              <div
                key={w.label}
                className={`py-1 ${w.allowed ? 'text-[#395D56]' : 'text-stone-400 line-through'}`}
              >
                {w.label}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((cell, idx) => {
              if (!cell.iso || !cell.day) {
                return <div key={`e-${idx}`} className="h-9" />;
              }
              const check = isCelebrationDateAllowed(cell.iso);
              const isSelected = cell.iso === selectedDate;

              if (!check.allowed) {
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    aria-disabled="true"
                    title={check.message}
                    onClick={() => setDisabledClickNotice(check.message || '')}
                    className="flex h-9 items-center justify-center rounded-xl bg-stone-200/70 text-xs font-medium text-stone-400 cursor-not-allowed"
                  >
                    {cell.day}
                  </button>
                );
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    setDisabledClickNotice('');
                    onDateChange(cell.iso!);
                  }}
                  className={`flex h-9 items-center justify-center rounded-xl text-xs font-semibold transition ${
                    isSelected
                      ? 'bg-[#1F2726] text-white shadow-xs ring-2 ring-[#5B8C83]'
                      : 'border border-[#CFE6E0] bg-white text-[#1F2726] hover:bg-[#E2F2EE]'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#EAE5DC] pt-2.5 text-[11px] text-[#546B66]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded border border-[#CFE6E0] bg-white" />
              Disponible (Vie, Sáb, Dom, Lun)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded bg-stone-200" />
              No disponible / &lt; 7 días
            </span>
          </div>
        </div>

        {/* Time Selector with Dynamic Day Range */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] p-4 md:col-span-5">
          <div className="space-y-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5B8C83]">
                <Calendar className="h-3.5 w-3.5" />
                Fecha elegida
              </div>
              <div className="mt-1 text-sm font-semibold capitalize text-[#1F2726]">
                {selectedDate ? formatLongDateES(selectedDate) : 'Seleccioná una fecha'}
              </div>
              {activeRule && (
                <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#E2F2EE] px-2.5 py-0.5 text-[11px] font-medium text-[#28534B]">
                  <Clock className="h-3 w-3" />
                  {activeRule.rangeLabel}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-[#546B66]">
                Horario de inicio deseado *
              </label>
              <input
                type="time"
                required
                min={activeRule?.start || '10:00'}
                max={activeRule?.end || '23:00'}
                value={selectedTime}
                onChange={(e) => onTimeChange(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#DFDDD6] bg-white px-3.5 py-2.5 text-sm font-medium text-[#1F2726] focus:border-[#5B8C83] focus:outline-none"
              />
            </div>

            {activeRule && (
              <div>
                <span className="text-[11px] font-medium text-[#546B66]">
                  Horarios sugeridos para {activeRule.label}:
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activeRule.quickSlots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => onTimeChange(slot)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        selectedTime === slot
                          ? 'bg-[#1F2726] text-white'
                          : 'border border-[#DFDDD6] bg-white text-[#4A5755] hover:border-[#5B8C83] hover:text-[#1F2726]'
                      }`}
                    >
                      {slot} hs
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 rounded-xl border border-[#DFDDD6] bg-white p-3 text-[11px] leading-relaxed text-[#546B66]">
            <strong className="text-[#1F2726]">Disponibilidad de Celebraciones:</strong>
            <br />• <strong>Viernes:</strong> 10:00 a 22:00 hs
            <br />• <strong>Sábado:</strong> 14:00 a 23:00 hs
            <br />• <strong>Domingo y Lunes:</strong> 14:00 a 22:00 hs
            <br />• Reserva mínima con <strong>7 días de anticipación</strong>.
          </div>
        </div>
      </div>

      {(!validation.ok && validation.error) || disabledClickNotice ? (
        <div className="flex items-center gap-2 rounded-2xl border border-[#E5B8A5] bg-[#FDF3EE] px-4 py-3 text-sm font-medium text-[#8F3F20]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {!validation.ok && validation.error ? validation.error : disabledClickNotice}
        </div>
      ) : null}
    </div>
  );
}
