import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Cake,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Heart,
  MapPin,
  Printer,
  Sparkles,
  Users,
  Wine,
} from 'lucide-react';
import { api } from '../lib/api';
import type { CelebrationPricing, CelebrationRequest } from '../types';
import { formatARS, formatLongDateES } from '../lib/format';
import { BrandLogo } from '../components/BrandLogo';
import { CelebrationDatePicker } from '../components/CelebrationDatePicker';
import {
  getNextValidCelebrationDateIso,
  validateCelebrationDateTime,
} from '../lib/celebrationSchedule';

const eventIcons: Record<string, typeof Cake> = {
  cumpleanos: Cake,
  despedida: Wine,
  teambuilding: Briefcase,
  privado: Heart,
};

export function CelebrationsPage() {
  const [pricing, setPricing] = useState<CelebrationPricing | null>(null);
  const [eventTypeId, setEventTypeId] = useState('');
  const [guestsCount, setGuestsCount] = useState(12);
  const [durationId, setDurationId] = useState<number>(0);
  const [experienceId, setExperienceId] = useState('');
  const [addonIds, setAddonIds] = useState<string[]>([]);

  const [preferredDate, setPreferredDate] = useState(() => getNextValidCelebrationDateIso());
  const [preferredTime, setPreferredTime] = useState('17:00');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [companyOrGroup, setCompanyOrGroup] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedRequest, setSubmittedRequest] = useState<CelebrationRequest | null>(null);

  useEffect(() => {
    api
      .getCelebrationPricing()
      .then((data) => {
        if (!data || typeof data !== 'object') return;
        const safeEventTypes = Array.isArray(data.eventTypes) ? data.eventTypes : [];
        const safeDurations = Array.isArray(data.durations) ? data.durations : [];
        const safeExperiences = Array.isArray(data.experiences) ? data.experiences : [];
        const safeAddons = Array.isArray(data.addons) ? data.addons : [];
        const minG = Math.max(1, data.minGuests || 6);
        const maxG = Math.max(minG, data.maxGuests || 30);
        const defG = Math.min(maxG, Math.max(minG, data.defaultGuests || minG));

        setPricing({
          ...data,
          minGuests: minG,
          maxGuests: maxG,
          defaultGuests: defG,
          eventTypes: safeEventTypes,
          durations: safeDurations,
          experiences: safeExperiences,
          addons: safeAddons,
        });
        setGuestsCount(defG);

        if (safeEventTypes.length > 0) {
          setEventTypeId((prev) =>
            safeEventTypes.some((e) => e.id === prev) ? prev : safeEventTypes[0].id
          );
        }
        if (safeDurations.length > 0) {
          setDurationId((prev) =>
            safeDurations.some((d) => d.id === prev) ? prev : safeDurations[0].id
          );
        }
        if (safeExperiences.length > 0) {
          setExperienceId((prev) =>
            safeExperiences.some((ex) => ex.id === prev) ? prev : safeExperiences[0].id
          );
        }
        setAddonIds((prev) => prev.filter((id) => safeAddons.some((a) => a.id === id)));
      })
      .catch(() => {
        setPricing(null);
      });
  }, []);

  const quote = useMemo(() => {
    if (!pricing) return null;
    const eventType =
      pricing.eventTypes.find((e) => e.id === eventTypeId) ||
      pricing.eventTypes[0] || {
        id: 'privado',
        label: 'Celebración Privada',
        tagline: '',
        basePerPersonArs: 35000,
      };
    const duration =
      pricing.durations.find((d) => d.id === durationId) ||
      pricing.durations[0] || {
        id: 0,
        name: '2 hs 30 min',
        hours: 2.5,
        shortDescription: '',
        label: '2 hs 30 min',
        priceAdjustmentArs: 0,
        active: true,
        sortOrder: 0,
      };
    const experience =
      pricing.experiences.find((ex) => ex.id === experienceId) ||
      pricing.experiences[0] || {
        dbId: 0,
        id: 'modelado-libre',
        title: 'Experiencia cerámica',
        label: 'Experiencia cerámica',
        description: '',
        included: true,
        extraPerPersonArs: 0,
        active: true,
        sortOrder: 0,
      };

    const safeGuests = Math.min(
      pricing.maxGuests,
      Math.max(pricing.minGuests, guestsCount)
    );

    let groupDiscountRate = 0;
    if (safeGuests >= 20) groupDiscountRate = 0.1;
    else if (safeGuests >= 14) groupDiscountRate = 0.05;

    const durationAdj = Math.max(0, Number(duration.priceAdjustmentArs) || 0);
    const experienceExtra = experience.included
      ? 0
      : Math.max(0, Number(experience.extraPerPersonArs) || 0);

    const basePerPerson = Math.round(
      eventType.basePerPersonArs + durationAdj + experienceExtra
    );
    const baseSubtotal = basePerPerson * safeGuests;
    const groupDiscountArs = Math.round(baseSubtotal * groupDiscountRate);

    const selectedAddons = pricing.addons.filter((a) => addonIds.includes(a.id));
    const addonsBreakdown = selectedAddons.map((addon) => ({
      ...addon,
      totalArs: addon.type === 'per_person' ? addon.priceArs * safeGuests : addon.priceArs,
    }));
    const addonsTotalArs = addonsBreakdown.reduce((acc, a) => acc + a.totalArs, 0);
    const estimatedTotalArs = baseSubtotal - groupDiscountArs + addonsTotalArs;
    const pricePerPersonArs = Math.round(estimatedTotalArs / safeGuests);

    return {
      eventType,
      duration,
      experience,
      guests: safeGuests,
      baseSubtotal,
      groupDiscountRate,
      groupDiscountArs,
      addonsBreakdown,
      addonsTotalArs,
      estimatedTotalArs,
      pricePerPersonArs,
    };
  }, [pricing, eventTypeId, guestsCount, durationId, experienceId, addonIds]);

  function toggleAddon(id: string) {
    setAddonIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    const scheduleCheck = validateCelebrationDateTime(preferredDate, preferredTime);
    if (!scheduleCheck.ok) {
      setError(scheduleCheck.error || 'Fecha u horario no permitido para celebraciones.');
      return;
    }

    setSubmitting(true);
    try {
      const validAddonIds = pricing
        ? addonIds.filter((id) => pricing.addons.some((a) => a.id === id))
        : [];
      const res = await api.createCelebrationRequest({
        eventTypeId: quote?.eventType.id || eventTypeId,
        preferredDate,
        preferredTime,
        guestsCount: quote?.guests || guestsCount,
        durationId: quote?.duration.id || durationId,
        durationHours: quote?.duration.hours || 2.5,
        experienceId: quote?.experience.id || experienceId,
        addonIds: validAddonIds,
        contactName,
        contactEmail,
        contactPhone,
        companyOrGroup,
        notes,
      });
      setSubmittedRequest(res.request);
      window.scrollTo({ top: 380, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos enviar tu solicitud.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="pb-20">
      {/* Editorial Hero */}
      <section className="relative overflow-hidden border-b border-[#E6DFD5] bg-[#1F2726] text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#C9E6E0]/20 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#C9E6E0]">
              <Sparkles className="h-3.5 w-3.5" />
              Eventos Privados · Capital Federal, Buenos Aires
            </span>
            <h1 className="font-display text-4xl font-medium leading-[1.08] sm:text-6xl">
              Celebraciones Especiales en el Atelier
            </h1>
            <p className="text-sm leading-relaxed text-[#C6D4D1] sm:text-base">
              Convertí un cumpleaños, una despedida o un encuentro de equipo en un recuerdo táctil
              que perdura en el tiempo. Cerramos Lörien solo para tu grupo —con arcilla, música,
              pastelería y copas— o vamos con nuestro Atelier Móvil a tu espacio en CABA.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="#cotizador"
                className="inline-flex items-center gap-2 rounded-full bg-[#C9E6E0] px-7 py-3.5 text-sm font-semibold text-[#1F2726] transition hover:bg-[#E2F2EE]"
              >
                Armar y cotizar mi evento en ARS
              </a>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-[2rem] border border-[#384B47] shadow-2xl">
              <img
                src="/images/celebration-event.jpg"
                alt="Celebraciones especiales en Lörien Cerámica"
                className="h-72 w-full object-cover sm:h-96"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Event Type Highlights (Dynamic from Admin & SQLite) */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {(pricing?.eventTypes || []).map((et) => {
            const Icon = eventIcons[et.id] || Sparkles;
            const active = eventTypeId === et.id;
            return (
              <button
                key={et.id}
                type="button"
                onClick={() => {
                  setEventTypeId(et.id);
                  document.getElementById('cotizador')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`flex flex-col overflow-hidden rounded-3xl border text-left transition ${
                  active
                    ? 'border-[#5B8C83] bg-[#EBF6F3] shadow-md ring-1 ring-[#5B8C83]'
                    : 'border-[#E6DFD5] bg-white hover:border-[#B7DCD4] hover:shadow-sm'
                }`}
              >
                {et.imageUrl && (
                  <div className="relative h-40 w-full overflow-hidden">
                    <img
                      src={et.imageUrl}
                      alt={et.label}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute left-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/90 text-[#2F5951] shadow-xs backdrop-blur">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                )}
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-[#1F2726]">
                      {et.label}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#4A5755]">{et.tagline}</p>
                    {et.availableDatesNote && (
                      <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#546B66]">
                        <Calendar className="h-3.5 w-3.5 shrink-0 text-[#5B8C83]" />
                        {et.availableDatesNote}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 border-t border-[#EFECE6] pt-3 text-xs font-semibold text-[#395D56]">
                    Desde {formatARS(et.basePerPersonArs)} / persona
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Interactive Quote Configurator & Request Form */}
      <section id="cotizador" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {submittedRequest ? (
          <div className="mx-auto max-w-3xl rounded-3xl border border-[#C9E6E0] bg-white p-8 shadow-lg sm:p-10">
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#E2F2EE] text-[#2B5A52]">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#5B8C83]">
                Solicitud Recibida
              </span>
              <h2 className="mt-2 font-display text-4xl font-semibold text-[#1F2726]">
                ¡Ya estamos preparando tu propuesta!
              </h2>
              <p className="mt-2 text-sm text-[#4A5755]">
                Recibimos la configuración de tu celebración en Lörien Cerámica. Nuestro equipo de
                eventos en Capital Federal te escribirá en menos de 24 hs para confirmar
                disponibilidad y bloquear la fecha.
              </p>
            </div>

            <div className="mt-8 rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6DFD5] pb-4">
                <BrandLogo size="sm" />
                <div className="text-right">
                  <div className="text-[11px] uppercase tracking-[0.2em] text-[#5B8C83]">
                    Código de Presupuesto
                  </div>
                  <div className="font-mono text-xl font-bold text-[#1F2726]">
                    {submittedRequest.request_code}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs text-[#6B7A77]">Tipo de celebración</span>
                  <p className="font-semibold text-[#1F2726]">{submittedRequest.event_title}</p>
                  {submittedRequest.company_or_group && (
                    <p className="text-xs text-[#546B66]">{submittedRequest.company_or_group}</p>
                  )}
                </div>
                <div>
                  <span className="text-xs text-[#6B7A77]">Fecha y horario tentativo</span>
                  <p className="font-semibold capitalize text-[#1F2726]">
                    {formatLongDateES(submittedRequest.preferred_date)}
                  </p>
                  <p className="text-xs text-[#546B66]">
                    {submittedRequest.preferred_time} hs · {submittedRequest.duration_hours} hs de
                    duración
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#6B7A77]">Experiencia cerámica</span>
                  <p className="font-medium text-[#1F2726]">{submittedRequest.experience_package}</p>
                  <p className="text-xs text-[#546B66]">{submittedRequest.guests_count} invitados</p>
                </div>
                <div>
                  <span className="text-xs text-[#6B7A77]">Contacto</span>
                  <p className="font-medium text-[#1F2726]">{submittedRequest.contact_name}</p>
                  <p className="text-xs text-[#546B66]">
                    {submittedRequest.contact_email} · {submittedRequest.contact_phone}
                  </p>
                </div>
              </div>

              {submittedRequest.addons.length > 0 && (
                <div className="mt-4 border-t border-[#E6DFD5] pt-4">
                  <span className="text-xs font-semibold uppercase tracking-[0.15em] text-[#5B8C83]">
                    Adicionales incluidos
                  </span>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {submittedRequest.addons.map((a) => (
                      <li
                        key={a}
                        className="rounded-full bg-[#E2F2EE] px-3 py-1 text-xs font-medium text-[#28534B]"
                      >
                        {a}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-white p-4 border border-[#D4E9E4]">
                <div>
                  <div className="text-xs text-[#546B66]">Presupuesto estimado total</div>
                  <div className="text-xs text-[#5B8C83]">
                    ({formatARS(submittedRequest.price_per_person_ars)} por persona)
                  </div>
                </div>
                <div className="font-display text-3xl font-bold text-[#1F2726]">
                  {formatARS(submittedRequest.estimated_total_ars)}
                </div>
              </div>
            </div>

            <div className="no-print mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-full border border-[#DFDDD6] bg-white px-5 py-2.5 text-sm font-medium text-[#1F2726] hover:bg-[#F2EEE7]"
              >
                <Printer className="h-4 w-4" />
                Imprimir resumen
              </button>
              <button
                type="button"
                onClick={() => setSubmittedRequest(null)}
                className="rounded-full bg-[#1F2726] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#324240]"
              >
                Cotizar otro evento
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left Configurator */}
            <form onSubmit={handleSubmit} className="space-y-7 lg:col-span-7">
              <div className="rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-xs sm:p-8 space-y-6">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#5B8C83]">
                    Configurador Interactivo
                  </span>
                  <h2 className="mt-1 font-display text-4xl font-medium text-[#1F2726]">
                    Armá tu Celebración a Medida
                  </h2>
                </div>

                {/* Guests Slider */}
                <div className="rounded-2xl border border-[#EFECE6] bg-[#FAF8F4] p-5">
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 text-sm font-semibold text-[#1F2726]">
                      <Users className="h-4 w-4 text-[#5B8C83]" />
                      Cantidad de invitados
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-3xl font-bold text-[#1F2726]">
                        {guestsCount}
                      </span>
                      <span className="text-xs text-[#546B66]">personas</span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={pricing?.minGuests || 6}
                    max={pricing?.maxGuests || 30}
                    value={guestsCount}
                    onChange={(e) => setGuestsCount(Number(e.target.value))}
                    className="mt-4 w-full accent-[#5B8C83]"
                  />
                  <div className="mt-1.5 flex justify-between text-[11px] text-[#6B7A77]">
                    <span>Mín. {pricing?.minGuests ?? 6} personas</span>
                    <span className="font-medium text-[#395D56]">
                      {guestsCount >= 20
                        ? '10% OFF aplicado por grupo grande'
                        : guestsCount >= 14
                        ? '5% OFF aplicado por grupo mediano'
                        : 'Descuento grupal desde 14 personas'}
                    </span>
                    <span>Máx. {pricing?.maxGuests ?? 30} personas</span>
                  </div>
                </div>

                {/* Duration */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#546B66]">
                    Duración de la experiencia
                  </label>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                    {(pricing?.durations || []).map((d) => {
                      const active = durationId === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDurationId(d.id)}
                          className={`rounded-2xl border p-3.5 text-left transition ${
                            active
                              ? 'border-[#5B8C83] bg-[#EBF6F3] ring-1 ring-[#5B8C83]'
                              : 'border-[#E6DFD5] bg-white hover:border-[#B7DCD4]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Clock className="h-4 w-4 text-[#5B8C83]" />
                            <span className="text-[11px] font-semibold text-[#395D56]">
                              {d.priceAdjustmentArs > 0
                                ? `+ ${formatARS(d.priceAdjustmentArs)}`
                                : 'Base'}
                            </span>
                          </div>
                          <div className="mt-2 text-xs font-semibold text-[#1F2726]">{d.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ceramic Experience */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#546B66]">
                    Propuesta cerámica del encuentro
                  </label>
                  <div className="mt-2.5 space-y-2.5">
                    {(pricing?.experiences || []).map((ex) => {
                      const active = experienceId === ex.id;
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => setExperienceId(ex.id)}
                          className={`w-full rounded-2xl border p-4 text-left transition ${
                            active
                              ? 'border-[#5B8C83] bg-[#EBF6F3] ring-1 ring-[#5B8C83]'
                              : 'border-[#E6DFD5] bg-white hover:border-[#B7DCD4]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-semibold text-[#1F2726]">{ex.label}</span>
                            <span className="shrink-0 text-xs font-semibold text-[#395D56]">
                              {ex.included || ex.extraPerPersonArs === 0
                                ? 'Incluido'
                                : `+ ${formatARS(ex.extraPerPersonArs)} / pers.`}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#546B66]">{ex.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Addons */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#546B66]">
                    Sumá experiencias y detalles opcionales
                  </label>
                  <div className="mt-2.5 space-y-2.5">
                    {(pricing?.addons || []).map((addon) => {
                      const checked = addonIds.includes(addon.id);
                      return (
                        <button
                          key={addon.id}
                          type="button"
                          onClick={() => toggleAddon(addon.id)}
                          className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition ${
                            checked
                              ? 'border-[#5B8C83] bg-[#EBF6F3]'
                              : 'border-[#E6DFD5] bg-white hover:border-[#B7DCD4]'
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                              checked
                                ? 'border-[#5B8C83] bg-[#5B8C83] text-white'
                                : 'border-[#CFC9BE] bg-white'
                            }`}
                          >
                            {checked && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <div className="flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-[#1F2726]">
                                {addon.label}
                              </span>
                              <span className="text-xs font-semibold text-[#395D56]">
                                {formatARS(addon.priceArs)}{' '}
                                {addon.type === 'per_person' ? '/ pers.' : 'fijo'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#546B66]">{addon.description}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Contact & Date Card */}
              <div className="rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-xs sm:p-8 space-y-5">
                <h3 className="font-display text-3xl font-medium text-[#1F2726]">
                  Reservá tu fecha tentativa
                </h3>

                <CelebrationDatePicker
                  selectedDate={preferredDate}
                  selectedTime={preferredTime}
                  onDateChange={(nextDate) => {
                    setPreferredDate(nextDate);
                    setError('');
                  }}
                  onTimeChange={(nextTime) => {
                    setPreferredTime(nextTime);
                    setError('');
                  }}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Tu nombre y apellido *"
                    className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                  />
                  <input
                    type="text"
                    value={companyOrGroup}
                    onChange={(e) => setCompanyOrGroup(e.target.value)}
                    placeholder="Nombre del agasajado o empresa (opcional)"
                    className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                  />
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Email de contacto *"
                    className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                  />
                  <input
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="Teléfono de contacto (ej. 11 5555-8899) *"
                    className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contanos detalles especiales: temática de colores, opciones sin TACC/veganas, necesidad de factura, música..."
                    className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none sm:col-span-2"
                  />
                </div>

                {error && (
                  <div className="flex items-center gap-2 rounded-2xl border border-[#E5B8A5] bg-[#FDF3EE] px-4 py-3 text-sm text-[#8F3F20]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1F2726] px-7 py-4 text-sm font-semibold text-white shadow-md transition hover:bg-[#324240] disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4 text-[#C9E6E0]" />
                  {submitting
                    ? 'Enviando solicitud...'
                    : 'Enviar Solicitud y Bloquear Presupuesto'}
                </button>
              </div>
            </form>

            {/* Right Sticky Live Summary */}
            <div className="lg:col-span-5">
              <div className="sticky top-24 rounded-3xl border border-[#C9E6E0] bg-white p-6 shadow-md sm:p-8">
                <div className="flex items-center justify-between border-b border-[#EFECE6] pb-4">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5B8C83]">
                      Presupuesto en Vivo
                    </span>
                    <h3 className="font-display text-3xl font-semibold text-[#1F2726]">
                      {quote?.eventType.label || 'Tu Celebración'}
                    </h3>
                  </div>
                  <span className="rounded-full bg-[#E2F2EE] px-3 py-1 text-xs font-semibold text-[#2F5951]">
                    ARS
                  </span>
                </div>

                {quote && (
                  <div className="mt-5 space-y-4 text-sm">
                    <div className="flex items-center justify-between text-[#4A5755]">
                      <span>Invitados</span>
                      <span className="font-semibold text-[#1F2726]">{quote.guests} personas</span>
                    </div>
                    <div className="flex items-center justify-between text-[#4A5755]">
                      <span>Duración</span>
                      <span className="font-semibold text-[#1F2726]">{quote.duration.name}</span>
                    </div>
                    <div className="border-t border-[#EFECE6] pt-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[#4A5755]">Experiencia base ({quote.experience.label})</span>
                        <span className="font-medium text-[#1F2726] shrink-0">
                          {formatARS(quote.baseSubtotal)}
                        </span>
                      </div>
                      {quote.groupDiscountArs > 0 && (
                        <div className="mt-1.5 flex items-center justify-between text-xs font-medium text-[#2F5951]">
                          <span>Descuento grupal ({Math.round(quote.groupDiscountRate * 100)}%)</span>
                          <span>- {formatARS(quote.groupDiscountArs)}</span>
                        </div>
                      )}
                    </div>

                    {quote.addonsBreakdown.length > 0 && (
                      <div className="space-y-1.5 border-t border-[#EFECE6] pt-3">
                        <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5B8C83]">
                          Adicionales
                        </div>
                        {quote.addonsBreakdown.map((item) => (
                          <div key={item.id} className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="text-[#4A5755]">{item.label}</span>
                            <span className="font-medium text-[#1F2726] shrink-0">
                              {formatARS(item.totalArs)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="rounded-2xl bg-[#F1F9F7] p-5 border border-[#CFE6E0]">
                      <div className="flex items-baseline justify-between">
                        <span className="text-sm font-semibold text-[#1F2726]">Total estimado</span>
                        <span className="font-display text-4xl font-bold text-[#1F2726]">
                          {formatARS(quote.estimatedTotalArs)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-xs text-[#395D56]">
                        <span>Valor promedio por invitado</span>
                        <span className="font-semibold">{formatARS(quote.pricePerPersonArs)}</span>
                      </div>
                    </div>

                    <div className="space-y-2 rounded-2xl bg-[#FAF8F4] p-4 text-xs text-[#546B66]">
                      <p className="flex items-center gap-2 font-semibold text-[#1F2726]">
                        <MapPin className="h-3.5 w-3.5 text-[#5B8C83]" />
                        Atelier Lörien · Capital Federal, Buenos Aires
                      </p>
                      <p>
                        Todos los eventos incluyen docente dedicada, arcilla gres, herramientas,
                        delantales de lino, doble horneada cerámica y empaque de retiro. Se reserva
                        fecha con el 40% de seña en ARS.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
