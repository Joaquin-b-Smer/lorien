import { useEffect, useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, MapPin, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import type { CalendarSession, Course } from '../types';
import { categoryShortLabel, formatARS, formatLongDateES } from '../lib/format';
import { EnrollmentModal } from '../components/EnrollmentModal';

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function toMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function CalendarPage() {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [category, setCategory] = useState<'todos' | 'taller' | 'seminario' | 'servicio'>('todos');
  const [sessions, setSessions] = useState<CalendarSession[]>([]);
  const [allCourses, setAllCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [enrollTarget, setEnrollTarget] = useState<{ course: Course; sessionId: number } | null>(
    null
  );

  const monthKey = toMonthKey(cursor);

  async function loadCalendarData() {
    setLoading(true);
    try {
      const [calRes, coursesRes] = await Promise.all([
        api.getCalendar(monthKey, category),
        api.getCourses(),
      ]);
      const nextSessions = Array.isArray(calRes?.sessions) ? calRes.sessions : [];
      setSessions(nextSessions);
      setAllCourses(Array.isArray(coursesRes?.courses) ? coursesRes.courses : []);

      if (nextSessions.length > 0) {
        const hasCurrent = nextSessions.some((s) => s.session_date === selectedDate);
        if (!hasCurrent) {
          setSelectedDate(nextSessions[0].session_date);
        }
      } else {
        setSelectedDate('');
      }
    } catch {
      setSessions([]);
      setAllCourses([]);
      setSelectedDate('');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCalendarData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthKey, category]);

  const sessionsByDate = useMemo(() => {
    const map: Record<string, CalendarSession[]> = {};
    for (const s of sessions) {
      if (!map[s.session_date]) map[s.session_date] = [];
      map[s.session_date].push(s);
    }
    return map;
  }, [sessions]);

  const calendarCells = useMemo(() => {
    const year = cursor.getFullYear();
    const monthIndex = cursor.getMonth();
    const firstDay = new Date(year, monthIndex, 1);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    // Convert JS Sunday=0 to Monday=0
    const startOffset = (firstDay.getDay() + 6) % 7;

    const cells: Array<{ iso: string | null; day: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ iso: null, day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ iso: toIsoDate(year, monthIndex, d), day: d });
    }
    return cells;
  }, [cursor]);

  const monthLabel = new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
  }).format(cursor);

  const selectedDaySessions = selectedDate ? sessionsByDate[selectedDate] || [] : [];

  function openBooking(sess: CalendarSession) {
    const course = allCourses.find((c) => c.id === sess.course_id);
    if (course) {
      setEnrollTarget({ course, sessionId: sess.id });
    }
  }

  return (
    <div className="pb-20">
      <section className="border-b border-[#E6DFD5] celadon-halo py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[#5B8C83]">
            Agenda Interactiva en Tiempo Real
          </span>
          <h1 className="mt-2 font-display text-4xl font-medium text-[#1F2726] sm:text-5xl">
            Calendario de Talleres y Seminarios
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4A5755] sm:text-base">
            Explorá las fechas disponibles en nuestro atelier de Capital Federal, verificá cupos al
            instante y reservá tu lugar directamente desde el día que mejor te quede.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Calendar Grid */}
          <div className="lg:col-span-8">
            <div className="rounded-3xl border border-[#E6DFD5] bg-white p-5 shadow-xs sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))
                    }
                    className="rounded-full border border-[#E6DFD5] p-2 hover:bg-[#F2EEE7]"
                    aria-label="Mes anterior"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <h2 className="min-w-[190px] text-center font-display text-3xl font-semibold capitalize text-[#1F2726]">
                    {monthLabel}
                  </h2>
                  <button
                    type="button"
                    onClick={() =>
                      setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))
                    }
                    className="rounded-full border border-[#E6DFD5] p-2 hover:bg-[#F2EEE7]"
                    aria-label="Mes siguiente"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="inline-flex flex-wrap rounded-full bg-[#F2EEE7] p-1">
                  {[
                    { id: 'todos' as const, label: 'Todos' },
                    { id: 'taller' as const, label: 'Talleres' },
                    { id: 'seminario' as const, label: 'Seminarios' },
                    { id: 'servicio' as const, label: 'Horno' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCategory(f.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        category === f.id
                          ? 'bg-[#1F2726] text-white'
                          : 'text-[#4A5755] hover:text-[#1F2726]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold uppercase tracking-[0.14em] text-[#6B7A77]">
                {WEEKDAYS.map((w) => (
                  <div key={w} className="py-2">
                    {w}
                  </div>
                ))}
              </div>

              {loading ? (
                <div className="mt-2 h-80 animate-pulse rounded-2xl bg-[#F4F1EB]" />
              ) : (
                <div className="mt-1 grid grid-cols-7 gap-1.5">
                  {calendarCells.map((cell, idx) => {
                    if (!cell.iso || !cell.day) {
                      return <div key={`empty-${idx}`} className="h-20 rounded-xl bg-[#FAF8F4]/50 sm:h-24" />;
                    }
                    const dayItems = sessionsByDate[cell.iso] || [];
                    const isSelected = selectedDate === cell.iso;
                    const hasItems = dayItems.length > 0;
                    const allFull = hasItems && dayItems.every((i) => i.available_seats <= 0);

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => setSelectedDate(cell.iso!)}
                        className={`flex h-20 flex-col justify-between rounded-2xl border p-2 text-left transition sm:h-24 ${
                          isSelected
                            ? 'border-[#5B8C83] bg-[#EBF6F3] ring-1 ring-[#5B8C83]'
                            : hasItems
                            ? 'border-[#D5E7E2] bg-white hover:border-[#5B8C83]'
                            : 'border-[#F0ECE4] bg-[#FAF8F4]/60 hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-semibold sm:text-sm ${
                              isSelected ? 'text-[#1F2726]' : hasItems ? 'text-[#1F2726]' : 'text-[#8C9996]'
                            }`}
                          >
                            {cell.day}
                          </span>
                          {hasItems && (
                            <span
                              className={`h-2 w-2 rounded-full ${
                                allFull ? 'bg-stone-400' : 'bg-[#5B8C83]'
                              }`}
                            />
                          )}
                        </div>

                        <div className="space-y-1 overflow-hidden">
                          {dayItems.slice(0, 2).map((item) => (
                            <div
                              key={item.id}
                              className={`truncate rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                                item.course_category === 'taller'
                                  ? 'bg-[#D6ECE7] text-[#1F2726]'
                                  : 'bg-[#F3E4DB] text-[#7D442B]'
                              }`}
                            >
                              {item.start_time} {item.course_technique}
                            </div>
                          ))}
                          {dayItems.length > 2 && (
                            <div className="text-[10px] font-medium text-[#546B66]">
                              +{dayItems.length - 2} más
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-[#EFECE6] pt-4 text-xs text-[#546B66]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-[#D6ECE7]" /> Taller Regular
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-[#F3E4DB]" /> Seminario Intensivo
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#5B8C83]" /> Cupos disponibles
                </span>
              </div>
            </div>
          </div>

          {/* Right Panel: Selected Day Sessions */}
          <div className="lg:col-span-4">
            <div className="sticky top-24 rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#5B8C83]">
                <CalendarIcon className="h-4 w-4" />
                Detalle del día
              </div>
              <h3 className="mt-1.5 font-display text-3xl font-semibold capitalize text-[#1F2726]">
                {selectedDate ? formatLongDateES(selectedDate) : 'Seleccioná una fecha'}
              </h3>

              {selectedDaySessions.length === 0 ? (
                <div className="mt-6 rounded-2xl bg-[#FAF8F4] p-5 text-sm text-[#546B66]">
                  No hay talleres ni seminarios programados para esta fecha. Elegí un día marcado en
                  el calendario o consultanos por una{' '}
                  <a href="/celebraciones" className="font-semibold text-[#395D56] underline">
                    celebración privada
                  </a>
                  .
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  {selectedDaySessions.map((sess) => {
                    const isFull = sess.available_seats <= 0;
                    return (
                      <div
                        key={sess.id}
                        className="rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ${
                              sess.course_category === 'taller'
                                ? 'bg-[#D6ECE7] text-[#1F2726]'
                                : sess.course_category === 'servicio'
                                ? 'bg-[#F3E2D6] text-[#8E4B2D]'
                                : 'bg-[#F3E4DB] text-[#7D442B]'
                            }`}
                          >
                            {categoryShortLabel(sess.course_category)}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isFull
                                ? 'bg-stone-200 text-stone-600'
                                : sess.available_seats <= 2
                                ? 'bg-[#F5E4DA] text-[#9A4E2F]'
                                : 'bg-[#E2F2EE] text-[#2F5951]'
                            }`}
                          >
                            {isFull
                              ? 'Cupo completo'
                              : `${sess.available_seats} de ${sess.capacity} libres`}
                          </span>
                        </div>

                        <h4 className="mt-2 font-display text-2xl font-semibold text-[#1F2726]">
                          {sess.course_title}
                        </h4>
                        <p className="mt-1 text-xs text-[#546B66]">{sess.schedule_note}</p>

                        <div className="mt-3 space-y-1 text-xs text-[#4A5755]">
                          <div className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-[#5B8C83]" />
                            {sess.start_time} a {sess.end_time} hs · {sess.course_duration_label}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[#5B8C83]" />
                            Capital Federal, Buenos Aires
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-[#EAE5DC] pt-3">
                          <span className="font-display text-2xl font-bold text-[#1F2726]">
                            {formatARS(sess.course_price_ars)}
                          </span>
                          <button
                            type="button"
                            disabled={isFull}
                            onClick={() => openBooking(sess)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#324240] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-[#C9E6E0]" />
                            {isFull ? 'Completo' : 'Inscribirme'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {enrollTarget && (
        <EnrollmentModal
          course={enrollTarget.course}
          initialSessionId={enrollTarget.sessionId}
          onClose={() => setEnrollTarget(null)}
          onSuccess={() => loadCalendarData()}
        />
      )}
    </div>
  );
}
