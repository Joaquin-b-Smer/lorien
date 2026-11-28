import { Calendar, Check, Clock, MapPin, Sparkles, User, X } from 'lucide-react';
import type { Course } from '../types';
import { categoryLabel, formatARS, formatDateES } from '../lib/format';

interface CourseDetailModalProps {
  course: Course;
  onClose: () => void;
  onEnroll: (course: Course, sessionId?: number) => void;
}

export function CourseDetailModal({ course, onClose, onEnroll }: CourseDetailModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[#E6DFD5] bg-[#FAF8F4] shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-full bg-white/90 p-2 text-[#1F2726] shadow-md backdrop-blur hover:bg-white"
          aria-label="Cerrar detalle"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="relative h-64 w-full overflow-hidden sm:h-72">
          <img src={course.image_url} alt={course.title} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1F2726]/80 via-[#1F2726]/20 to-transparent" />
          <div className="absolute bottom-5 left-6 right-6 text-white">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#C9E6E0] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1F2726]">
                {categoryLabel(course.category)}
              </span>
              <span className="rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur">
                {course.technique}
              </span>
              <span className="rounded-full bg-white/20 px-3 py-1 text-xs backdrop-blur">
                Nivel: {course.level}
              </span>
            </div>
            <h2 className="mt-2.5 font-display text-3xl font-semibold sm:text-4xl">
              {course.title}
            </h2>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-7">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6DFD5] bg-white p-4">
            <div className="space-y-1 text-sm">
              <div className="flex items-center gap-2 text-[#4A5755]">
                <Clock className="h-4 w-4 text-[#5B8C83]" />
                <span>{course.duration_label}</span>
              </div>
              <div className="flex items-center gap-2 text-[#4A5755]">
                <User className="h-4 w-4 text-[#5B8C83]" />
                <span>
                  Dicta <strong className="text-[#1F2726]">{course.instructor}</strong> ·{' '}
                  {course.instructor_role}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#4A5755]">
                <MapPin className="h-4 w-4 text-[#5B8C83]" />
                <span>Atelier Lörien · Capital Federal, Buenos Aires</span>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <div className="text-xs uppercase tracking-[0.15em] text-[#5B8C83]">Valor</div>
              <div className="font-display text-3xl font-bold text-[#1F2726]">
                {formatARS(course.price_ars)}
              </div>
              <div className="text-[11px] text-[#546B66]">10% OFF abonando por transferencia</div>
            </div>
          </div>

          <div>
            <h3 className="font-display text-2xl font-semibold text-[#1F2726]">
              Sobre esta experiencia
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5755]">{course.description}</p>
          </div>

          <div>
            <h3 className="font-display text-2xl font-semibold text-[#1F2726]">Qué incluye</h3>
            <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {course.includes.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl border border-[#EFECE6] bg-white p-3 text-sm text-[#394745]"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E2F2EE] text-[#2F5951]">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-display text-2xl font-semibold text-[#1F2726]">
              Próximas fechas disponibles
            </h3>
            <div className="mt-3 space-y-2.5">
              {course.sessions.length === 0 ? (
                <p className="text-sm text-[#546B66]">
                  Próximamente anunciaremos nuevas fechas para este mes.
                </p>
              ) : (
                course.sessions.map((s) => {
                  const full = s.available_seats <= 0;
                  return (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6DFD5] bg-white px-4 py-3.5"
                    >
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold capitalize text-[#1F2726]">
                          <Calendar className="h-4 w-4 text-[#5B8C83]" />
                          {formatDateES(s.session_date)} · {s.start_time} a {s.end_time} hs
                        </div>
                        <p className="mt-0.5 text-xs text-[#546B66]">{s.schedule_note}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            full
                              ? 'bg-stone-200 text-stone-600'
                              : s.available_seats <= 2
                              ? 'bg-[#F5E4DA] text-[#9A4E2F]'
                              : 'bg-[#E2F2EE] text-[#2F5951]'
                          }`}
                        >
                          {full
                            ? 'Cupo completo'
                            : `${s.available_seats} ${s.available_seats === 1 ? 'cupo libre' : 'cupos libres'}`}
                        </span>
                        <button
                          type="button"
                          disabled={full}
                          onClick={() => onEnroll(course, s.id)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#324240] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-[#C9E6E0]" />
                          Reservar
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
