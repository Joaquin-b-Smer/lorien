import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  Gift,
  HeartHandshake,
  MapPin,
  Sparkles,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Course, OverviewResponse } from '../types';
import { categoryShortLabel, formatARS, formatDateES } from '../lib/format';
import { CourseDetailModal } from '../components/CourseDetailModal';
import { EnrollmentModal } from '../components/EnrollmentModal';
import { ContactSection } from '../components/ContactSection';

const faqs = [
  {
    q: '¿Necesito experiencia previa para anotarme en un taller o seminario?',
    a: '¡Para nada! La mayoría de nuestros talleres regulares y seminarios intensivos están pensados para principiantes absolutos. Te acompañamos paso a paso desde el primer contacto con la arcilla.',
  },
  {
    q: '¿Los precios en ARS incluyen materiales y horneadas?',
    a: 'Sí. Todos los talleres y seminarios de Lörien incluyen pasta de gres de alta temperatura, herramientas, delantales, esmaltes propios del atelier, doble horneada (bizcocho + esmalte a 1220 °C) y merienda o infusiones.',
  },
  {
    q: '¿Cuándo puedo retirar mis piezas terminadas?',
    a: 'El proceso de secado lento, primera horneada, esmaltado y horneada final demora aproximadamente entre 15 y 21 días corridos. Apenas salen del horno te avisamos para que pases a retirarlas por nuestro atelier en Ballivian 2329.',
  },
  {
    q: '¿Cómo funcionan las celebraciones especiales privadas?',
    a: 'Cerramos el atelier exclusivamente para tu grupo (de 6 a 30 personas) o llevamos el Atelier Móvil a tu domicilio en CABA. Podés usar nuestro cotizador interactivo para estimar el valor en ARS y enviarnos tu fecha tentativa.',
  },
];

export function HomePage() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailCourse, setDetailCourse] = useState<Course | null>(null);
  const [enrollTarget, setEnrollTarget] = useState<{ course: Course; sessionId?: number } | null>(
    null
  );
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  async function loadOverview() {
    try {
      const data = await api.getOverview();
      if (data && typeof data === 'object' && data.stats) {
        setOverview(data);
      } else {
        setOverview(null);
      }
    } catch {
      setOverview(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-[#E6DFD5] celadon-halo">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="lg:col-span-6 space-y-6">
            <a
              href="https://maps.app.goo.gl/v2w8oMdg23PoJd9w9?g_st=ic"
              target="_blank"
              rel="noopener noreferrer"
              title="Ver ubicación en Google Maps"
              className="group inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#B7DCD4] bg-white/80 px-4 py-1.5 text-xs font-medium text-[#395D56] shadow-xs backdrop-blur transition hover:border-[#5B8C83] hover:bg-[#E2F2EE] hover:text-[#1F2726] hover:shadow-sm"
            >
              <MapPin className="h-3.5 w-3.5 text-[#5B8C83] transition group-hover:scale-110 group-hover:text-[#1F2726]" />
              <span>Atelier de Cerámica · Ballivian 2329, Buenos Aires</span>
            </a>

            <h1 className="font-display text-5xl font-medium leading-[1.06] tracking-tight text-[#1F2726] sm:text-6xl">
              El arte sereno de dar forma con{' '}
              <span className="italic text-[#395D56]">tus propias manos</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-[#4A5755] sm:text-lg">
              En <strong className="font-semibold text-[#1F2726]">Lörien Cerámica</strong> te
              invitamos a pausar el ritmo de la ciudad. Descubrí nuestros talleres regulares de
              modelado y torno, seminarios intensivos de esmaltes celadón y celebraciones privadas
              inolvidables.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                to="/talleres"
                className="inline-flex items-center gap-2 rounded-full bg-[#1F2726] px-7 py-3.5 text-sm font-semibold text-[#FAF8F4] shadow-md transition hover:bg-[#324240]"
              >
                Explorar Talleres y Seminarios
                <ArrowRight className="h-4 w-4 text-[#C9E6E0]" />
              </Link>
              <Link
                to="/celebraciones"
                className="inline-flex items-center gap-2 rounded-full border border-[#B7DCD4] bg-white/90 px-6 py-3.5 text-sm font-semibold text-[#1F2726] transition hover:bg-[#E2F2EE]"
              >
                <Gift className="h-4 w-4 text-[#5B8C83]" />
                Celebraciones Especiales
              </Link>
            </div>

            {/* Live Studio Stats */}
            <div className="grid grid-cols-3 gap-4 border-t border-[#E1DCD2] pt-6">
              <div>
                <div className="font-display text-3xl font-semibold text-[#1F2726]">
                  {loading
                    ? '…'
                    : (overview?.stats?.activeTalleres ?? 0) +
                      (overview?.stats?.activeSeminarios ?? 0) +
                      (overview?.stats?.activeServicios ?? 0)}
                </div>
                <div className="text-xs text-[#546B66]">Propuestas activas</div>
              </div>
              <div>
                <div className="font-display text-3xl font-semibold text-[#1F2726]">
                  {loading ? '…' : (overview?.stats?.openSeats ?? 0)}
                </div>
                <div className="text-xs text-[#546B66]">Cupos libres ahora</div>
              </div>
              <div>
                <div className="font-display text-3xl font-semibold text-[#1F2726]">1060°C</div>
                <div className="text-xs text-[#546B66]">Baja temperatura</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative">
              <div className="overflow-hidden rounded-[2rem] border border-[#D8E7E3] bg-white p-2.5 shadow-xl">
                <img
                  src="/images/hero-atelier.jpg"
                  alt="Atelier Lörien Cerámica en Buenos Aires"
                  className="h-[380px] w-full rounded-[1.5rem] object-cover sm:h-[470px]"
                />
              </div>

              {/* Floating Logo Card */}
              <div className="absolute -bottom-5 left-5 hidden items-center gap-3.5 rounded-2xl border border-[#C9E6E0] bg-white/95 p-3.5 pr-5 shadow-lg backdrop-blur sm:flex">
                <div className="h-16 w-16 shrink-0">
                  <img
                    src="/images/logo-lorien.png?v=2"
                    alt="Emblema Lörien"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5B8C83]">
                    Inscripciones Abiertas
                  </div>
                  <div className="font-display text-xl font-semibold text-[#1F2726]">
                    Grupos reducidos en CABA
                  </div>
                  <div className="text-xs text-[#546B66]">Materiales, esmaltes y horneadas incluidos</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PILLARS / EL ATELIER */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-semibold uppercase tracking-[0.26em] text-[#5B8C83]">
            Experiencia Lörien
          </span>
          <h2 className="mt-2 font-display text-4xl font-medium text-[#1F2726] sm:text-5xl">
            Tres formas de vivir la cerámica
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#4A5755] sm:text-base">
            Desde una práctica semanal de conexión hasta seminarios técnicos y celebraciones
            privadas pensadas al detalle.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: Flame,
              tag: 'Práctica Continua',
              title: 'Talleres Regulares',
              desc: 'Clases semanales de modelado manual, torno alfarero y vajilla de autor. Grupos íntimos de 6 a 10 personas con seguimiento personalizado.',
              to: '/talleres?category=taller',
              cta: 'Ver talleres mensuales',
            },
            {
              icon: Sparkles,
              tag: 'Jornada Única',
              title: 'Seminarios Intensivos',
              desc: 'Encuentros de 3 a 4 horas sobre esmaltes celadón, impronta botánica y primer acercamiento al torno. Ideales para probar o perfeccionarte.',
              to: '/talleres?category=seminario',
              cta: 'Explorar seminarios',
            },
            {
              icon: HeartHandshake,
              tag: 'Eventos a Medida',
              title: 'Celebraciones Especiales',
              desc: 'Cumpleaños creativos, despedidas "Barro & Copas" y Team Building para empresas en Buenos Aires. Configurá y cotizá tu evento en ARS.',
              to: '/celebraciones',
              cta: 'Armar mi celebración',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="group flex flex-col justify-between rounded-3xl border border-[#E6DFD5] bg-white p-7 transition hover:-translate-y-1 hover:border-[#B7DCD4] hover:shadow-lg"
              >
                <div>
                  <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E2F2EE] text-[#2F5951]">
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5B8C83]">
                    {card.tag}
                  </div>
                  <h3 className="mt-1.5 font-display text-3xl font-medium text-[#1F2726]">
                    {card.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#4A5755]">{card.desc}</p>
                </div>
                <Link
                  to={card.to}
                  className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-[#1F2726] group-hover:text-[#395D56]"
                >
                  {card.cta}
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* FEATURED COURSES */}
      <section className="border-y border-[#E6DFD5] bg-[#F2EEE7]/70 py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[#5B8C83]">
                Próximas Cohortes · Cupos en Tiempo Real
              </span>
              <h2 className="mt-2 font-display text-4xl font-medium text-[#1F2726] sm:text-5xl">
                Talleres y Seminarios Destacados
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <Link
                to="/calendario"
                className="inline-flex items-center gap-2 rounded-full border border-[#D8D1C5] bg-white px-5 py-2.5 text-sm font-medium text-[#1F2726] hover:bg-[#E2F2EE]"
              >
                <Calendar className="h-4 w-4 text-[#5B8C83]" />
                Ver Calendario
              </Link>
              <Link
                to="/talleres"
                className="inline-flex items-center gap-2 rounded-full bg-[#1F2726] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#324240]"
              >
                Ver todo el catálogo
                <ArrowRight className="h-4 w-4 text-[#C9E6E0]" />
              </Link>
            </div>
          </div>

          {loading ? (
            <div className="mx-auto mt-10 flex max-w-[1200px] flex-col items-center justify-center gap-6 md:flex-row md:items-stretch">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-96 w-full max-w-[380px] animate-pulse rounded-3xl bg-white/70 md:flex-1"
                />
              ))}
            </div>
          ) : (
            <div className="mx-auto mt-10 flex max-w-[1200px] flex-col items-center justify-center gap-6 md:flex-row md:flex-wrap md:items-stretch">
              {(overview?.featuredCourses || []).map((course) => (
                <article
                  key={course.id}
                  className="flex w-full max-w-[380px] flex-col overflow-hidden rounded-3xl border border-[#E6DFD5] bg-white text-left shadow-xs transition hover:border-[#B7DCD4] hover:shadow-md md:w-[calc(33.333%-1rem)] md:max-w-[384px]"
                >
                  <div className="relative h-48 overflow-hidden">
                    <img
                      src={course.image_url}
                      alt={course.title}
                      className="h-full w-full object-cover transition duration-500 hover:scale-105"
                    />
                    <span
                      className={`absolute left-3.5 top-3.5 rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] ${
                        course.category === 'taller'
                          ? 'bg-[#C9E6E0] text-[#1F2726]'
                          : course.category === 'servicio'
                          ? 'bg-[#BE7F61] text-white'
                          : 'bg-[#1F2726]/85 text-[#FAF8F4]'
                      }`}
                    >
                      {categoryShortLabel(course.category)}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="text-[11px] font-medium text-[#5B8C83]">
                        {course.technique} · {course.level}
                      </div>
                      <h3 className="mt-1 font-display text-2xl font-semibold leading-snug text-[#1F2726]">
                        {course.title}
                      </h3>
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#4A5755]">
                        {course.short_description}
                      </p>

                      <div className="mt-4 space-y-1.5 text-xs text-[#546B66]">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-[#5B8C83]" />
                          {course.duration_label}
                        </div>
                        {course.next_session && (
                          <div className="flex items-center gap-1.5 capitalize">
                            <Calendar className="h-3.5 w-3.5 text-[#5B8C83]" />
                            Próxima: {formatDateES(course.next_session.session_date)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 border-t border-[#F0ECE4] pt-4">
                      <div className="flex items-baseline justify-between">
                        <span className="font-display text-2xl font-bold text-[#1F2726]">
                          {formatARS(course.price_ars)}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            course.total_available_seats > 0
                              ? 'bg-[#E2F2EE] text-[#2F5951]'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {course.total_available_seats > 0
                            ? `${course.total_available_seats} cupos`
                            : 'Completo'}
                        </span>
                      </div>

                      <div className="mt-3.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailCourse(course)}
                          className="rounded-full border border-[#DFDDD6] bg-white px-3 py-2 text-xs font-semibold text-[#1F2726] transition hover:bg-[#F2EEE7]"
                        >
                          Ver detalles
                        </button>
                        <button
                          type="button"
                          disabled={course.total_available_seats <= 0}
                          onClick={() => setEnrollTarget({ course })}
                          className="rounded-full bg-[#1F2726] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#324240] disabled:opacity-40"
                        >
                          Inscribirme
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* CELEBRATIONS SPOTLIGHT */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-[2.25rem] border border-[#C9E6E0] bg-[#1F2726] text-white shadow-xl">
          <div className="grid items-center lg:grid-cols-12">
            <div className="p-8 sm:p-12 lg:col-span-6 space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C9E6E0]/20 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#C9E6E0]">
                <Sparkles className="h-3.5 w-3.5" />
                Celebraciones Especiales en CABA
              </span>
              <h2 className="font-display text-4xl font-medium leading-tight sm:text-5xl">
                Cumpleaños, despedidas y team building entre barro y copas
              </h2>
              <p className="text-sm leading-relaxed text-[#C6D4D1] sm:text-base">
                Reservá nuestro atelier en Capital Federal en exclusiva para tu grupo. Cada invitado
                crea y decora su propia pieza de cerámica mientras disfrutan de pastelería
                artesanal, brindis y ambientación botánica.
              </p>
              <ul className="grid gap-2.5 text-sm text-[#DFEAE7] sm:grid-cols-2">
                {[
                  'Grupos privados de 6 a 30 personas',
                  'Opción "Barro & Copas" o merienda',
                  'Cotizador interactivo inmediato en ARS',
                  'Formato Atelier Móvil a domicilio en CABA',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#C9E6E0] shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link
                  to="/celebraciones#cotizador"
                  className="inline-flex items-center gap-2 rounded-full bg-[#C9E6E0] px-7 py-3.5 text-sm font-semibold text-[#1F2726] transition hover:bg-[#E2F2EE]"
                >
                  Cotizar mi Celebración en ARS
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="h-72 lg:col-span-6 lg:h-full">
              <img
                src="/images/celebration-event.jpg"
                alt="Celebración especial de cerámica en Lörien"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* TESTIMONIALS & FAQ */}
      <section className="border-t border-[#E6DFD5] bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-14 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-6">
              <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[#5B8C83]">
                Voces del Atelier
              </span>
              <h2 className="font-display text-4xl font-medium text-[#1F2726]">
                Lo que dicen quienes pasaron por Lörien
              </h2>

              <div className="space-y-4">
                {[
                  {
                    quote:
                      '“Festejé mis 30 en Lörien con 14 amigas y fue mágico. La luz del taller, la paciencia de las profes y retirar nuestras tazas celadón semanas después fue el mejor recuerdo.”',
                    author: 'Milagros S. · Cumpleaños Creativo',
                  },
                  {
                    quote:
                      '“Hice el seminario de esmaltes celadón y después me quedé en el taller mensual de torno. Grupos chicos de verdad y una calma que no encontrás en otro lugar de Capital.”',
                    author: 'Ignacio R. · Alumno de Torno Alfarero',
                  },
                  {
                    quote:
                      '“Organizamos el team building de fin de trimestre de nuestro estudio en Palermo. Todo impecable: catering, música, factura y empaque de regalo.”',
                    author: 'Carolina M. · Directora de Personas',
                  },
                ].map((t, i) => (
                  <blockquote
                    key={i}
                    className="rounded-2xl border border-[#EFECE6] bg-[#FAF8F4] p-5"
                  >
                    <p className="text-sm italic leading-relaxed text-[#384644]">{t.quote}</p>
                    <footer className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#5B8C83]">
                      <Users className="h-3.5 w-3.5" />
                      {t.author}
                    </footer>
                  </blockquote>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7">
              <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[#5B8C83]">
                Preguntas Frecuentes
              </span>
              <h2 className="mt-2 font-display text-4xl font-medium text-[#1F2726]">
                Todo lo que necesitás saber
              </h2>

              <div className="mt-6 space-y-3">
                {faqs.map((item, idx) => {
                  const open = openFaq === idx;
                  return (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4]"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaq(open ? null : idx)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium text-[#1F2726]"
                      >
                        <span className="text-sm sm:text-base">{item.q}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[#5B8C83] transition-transform ${
                            open ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {open && (
                        <div className="border-t border-[#EAE5DC] bg-white px-5 py-4 text-sm leading-relaxed text-[#4A5755]">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CONTACTO */}
      <ContactSection />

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
          onSuccess={() => loadOverview()}
        />
      )}
    </div>
  );
}
