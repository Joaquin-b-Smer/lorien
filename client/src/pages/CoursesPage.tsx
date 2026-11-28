import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, Clock, Filter, Search, Sparkles, User } from 'lucide-react';
import { api } from '../lib/api';
import type { Course } from '../types';
import { categoryLabel, formatARS, formatDateES } from '../lib/format';
import { CourseDetailModal } from '../components/CourseDetailModal';
import { EnrollmentModal } from '../components/EnrollmentModal';

export function CoursesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'todos';

  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<string>(initialCategory);
  const [level, setLevel] = useState<string>('todos');
  const [technique, setTechnique] = useState<string>('todas');
  const [search, setSearch] = useState<string>('');

  const [detailCourse, setDetailCourse] = useState<Course | null>(null);
  const [enrollTarget, setEnrollTarget] = useState<{ course: Course; sessionId?: number } | null>(
    null
  );

  async function loadCourses() {
    setLoading(true);
    try {
      const res = await api.getCourses();
      setCourses(Array.isArray(res?.courses) ? res.courses : []);
    } catch {
      setCourses([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCourses();
  }, []);

  useEffect(() => {
    const paramCat = searchParams.get('category');
    if (paramCat && ['todos', 'taller', 'seminario', 'servicio'].includes(paramCat)) {
      setCategory(paramCat);
    }
  }, [searchParams]);

  const techniques = useMemo(() => {
    const set = new Set(courses.map((c) => c.technique));
    return ['todas', ...Array.from(set)];
  }, [courses]);

  const filtered = useMemo(() => {
    return courses.filter((c) => {
      if (category !== 'todos' && c.category !== category) return false;
      if (level !== 'todos' && c.level !== level) return false;
      if (technique !== 'todas' && c.technique !== technique) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${c.title} ${c.short_description} ${c.technique} ${c.instructor}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [courses, category, level, technique, search]);

  function selectCategory(next: string) {
    setCategory(next);
    if (next === 'todos') {
      searchParams.delete('category');
    } else {
      searchParams.set('category', next);
    }
    setSearchParams(searchParams, { replace: true });
  }

  return (
    <div className="pb-20">
      {/* Header Banner */}
      <section className="border-b border-[#E6DFD5] celadon-halo py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[#5B8C83]">
            Catálogo en Tiempo Real · Capital Federal, Buenos Aires
          </span>
          <h1 className="mt-2 font-display text-4xl font-medium text-[#1F2726] sm:text-5xl">
            Talleres y Seminarios de Cerámica
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4A5755] sm:text-base">
            Elegí entre nuestros talleres regulares mensuales o sumate a un seminario intensivo de
            jornada única. Todos los valores están expresados en Pesos Argentinos (ARS) e incluyen
            materiales y horneadas.
          </p>

          {/* Filter Bar */}
          <div className="mt-8 rounded-3xl border border-[#DFDDD6] bg-white/90 p-4 shadow-xs backdrop-blur">
            <div className="flex flex-wrap items-center justify-between gap-4">
              {/* Category Pills */}
              <div className="inline-flex flex-wrap rounded-full bg-[#F2EEE7] p-1">
                {[
                  { id: 'todos', label: 'Todos' },
                  { id: 'taller', label: 'Talleres' },
                  { id: 'seminario', label: 'Seminarios' },
                  { id: 'servicio', label: 'Alquiler de Horno' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => selectCategory(tab.id)}
                    className={`rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                      category === tab.id
                        ? 'bg-[#1F2726] text-white shadow-xs'
                        : 'text-[#4A5755] hover:text-[#1F2726]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Search & dropdowns */}
              <div className="flex flex-1 flex-wrap items-center justify-end gap-2.5">
                <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A8C88]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar técnica, docente..."
                    className="w-full rounded-full border border-[#E6DFD5] bg-[#FAF8F4] py-2 pl-10 pr-4 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="inline-flex items-center gap-2">
                  <Filter className="h-4 w-4 text-[#5B8C83] hidden sm:block" />
                  <select
                    value={technique}
                    onChange={(e) => setTechnique(e.target.value)}
                    className="rounded-full border border-[#E6DFD5] bg-[#FAF8F4] px-3.5 py-2 text-xs font-medium text-[#1F2726] focus:border-[#5B8C83] focus:outline-none"
                  >
                    {techniques.map((t) => (
                      <option key={t} value={t}>
                        {t === 'todas' ? 'Todas las técnicas' : t}
                      </option>
                    ))}
                  </select>

                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="rounded-full border border-[#E6DFD5] bg-[#FAF8F4] px-3.5 py-2 text-xs font-medium text-[#1F2726] focus:border-[#5B8C83] focus:outline-none"
                  >
                    <option value="todos">Todos los niveles</option>
                    <option value="Inicial">Inicial</option>
                    <option value="Intermedio">Intermedio</option>
                    <option value="Todos los niveles">Todos los niveles</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Course Grid */}
      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
        {loading ? (
          <div className="grid gap-7 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-[460px] animate-pulse rounded-3xl bg-[#EFECE6]" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl border border-[#E6DFD5] bg-white p-12 text-center">
            <h3 className="font-display text-3xl text-[#1F2726]">
              No encontramos propuestas con esos filtros
            </h3>
            <p className="mt-2 text-sm text-[#546B66]">
              Probá limpiando la búsqueda o cambiando la técnica seleccionada.
            </p>
            <button
              type="button"
              onClick={() => {
                selectCategory('todos');
                setLevel('todos');
                setTechnique('todas');
                setSearch('');
              }}
              className="mt-5 rounded-full bg-[#1F2726] px-6 py-2.5 text-sm font-medium text-white"
            >
              Mostrar todos los talleres y seminarios
            </button>
          </div>
        ) : (
          <div className="grid gap-7 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((course) => (
              <article
                key={course.id}
                className="flex flex-col overflow-hidden rounded-3xl border border-[#E6DFD5] bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-[#B7DCD4] hover:shadow-lg"
              >
                <div className="relative h-56 overflow-hidden">
                  <img
                    src={course.image_url}
                    alt={course.title}
                    className="h-full w-full object-cover transition duration-500 hover:scale-105"
                  />
                  <div className="absolute left-4 top-4 flex items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${
                        course.category === 'taller'
                          ? 'bg-[#C9E6E0] text-[#1F2726]'
                          : course.category === 'servicio'
                          ? 'bg-[#BE7F61] text-white'
                          : 'bg-[#1F2726]/85 text-white'
                      }`}
                    >
                      {categoryLabel(course.category)}
                    </span>
                    <span className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium text-[#1F2726] backdrop-blur">
                      {course.level}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-6">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[#5B8C83]">
                      {course.technique}
                    </div>
                    <h2 className="mt-1 font-display text-3xl font-semibold leading-tight text-[#1F2726]">
                      {course.title}
                    </h2>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#4A5755]">
                      {course.short_description}
                    </p>

                    <div className="mt-4 space-y-1.5 rounded-2xl bg-[#FAF8F4] p-3.5 text-xs text-[#4A5755]">
                      <div className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-[#5B8C83]" />
                        <span>{course.duration_label}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <User className="h-3.5 w-3.5 text-[#5B8C83]" />
                        <span>Docente: {course.instructor}</span>
                      </div>
                      <div className="flex items-center gap-2 capitalize">
                        <Calendar className="h-3.5 w-3.5 text-[#5B8C83]" />
                        <span>
                          {course.next_session
                            ? `Próxima fecha: ${formatDateES(course.next_session.session_date)} (${course.next_session.start_time} hs)`
                            : 'Nuevas fechas próximamente'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 border-t border-[#EFECE6] pt-4">
                    <div className="flex items-end justify-between">
                      <div>
                        <div className="text-[11px] text-[#6B7A77]">Inversión total</div>
                        <div className="font-display text-3xl font-bold text-[#1F2726]">
                          {formatARS(course.price_ars)}
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          course.total_available_seats <= 0
                            ? 'bg-stone-200 text-stone-600'
                            : course.total_available_seats <= 3
                            ? 'bg-[#F5E4DA] text-[#9A4E2F]'
                            : 'bg-[#E2F2EE] text-[#2F5951]'
                        }`}
                      >
                        {course.total_available_seats <= 0
                          ? 'Sin cupos'
                          : `${course.total_available_seats} cupos abiertos`}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setDetailCourse(course)}
                        className="rounded-full border border-[#DFDDD6] bg-white px-4 py-2.5 text-xs font-semibold text-[#1F2726] transition hover:bg-[#F2EEE7]"
                      >
                        Programa y fechas
                      </button>
                      <button
                        type="button"
                        disabled={course.total_available_seats <= 0}
                        onClick={() => setEnrollTarget({ course })}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1F2726] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#324240] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#C9E6E0]" />
                        Inscribirme
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {detailCourse && (
        <CourseDetailModal
          course={detailCourse}
          onClose={() => setDetailCourse(null)}
          onEnroll={(course, sessionId) => {
            setDetailCourse(null);
            setEnrollTarget({ course, sessionId });
          }}
        />
      )}

      {enrollTarget && (
        <EnrollmentModal
          course={enrollTarget.course}
          initialSessionId={enrollTarget.sessionId}
          onClose={() => setEnrollTarget(null)}
          onSuccess={() => loadCourses()}
        />
      )}
    </div>
  );
}
