import { FormEvent, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Landmark,
  MapPin,
  Printer,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { Course, Enrollment, Session } from '../types';
import { api } from '../lib/api';
import { formatARS, formatLongDateES, paymentMethodLabel } from '../lib/format';
import { BrandLogo } from './BrandLogo';

interface EnrollmentModalProps {
  course: Course;
  initialSessionId?: number;
  onClose: () => void;
  onSuccess?: (enrollment: Enrollment) => void;
}

export function EnrollmentModal({
  course,
  initialSessionId,
  onClose,
  onSuccess,
}: EnrollmentModalProps) {
  const openSessions = useMemo(
    () => course.sessions.filter((s) => s.available_seats > 0 && s.status !== 'cancelled'),
    [course.sessions]
  );

  const defaultSession =
    openSessions.find((s) => s.id === initialSessionId) || openSessions[0] || null;

  const [selectedSessionId, setSelectedSessionId] = useState<number>(defaultSession?.id || 0);
  const [seats, setSeats] = useState<number>(1);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('Sin experiencia previa');
  const [paymentMethod, setPaymentMethod] = useState<'transferencia' | 'mercadopago' | 'sena_atelier'>(
    'transferencia'
  );
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<Enrollment | null>(null);

  const activeSession: Session | undefined = openSessions.find((s) => s.id === selectedSessionId);
  const maxSeats = Math.min(6, activeSession?.available_seats || 1);

  const pricing = useMemo(() => {
    const subtotal = course.price_ars * seats;
    const discount = paymentMethod === 'transferencia' ? Math.round(subtotal * 0.1) : 0;
    const total = subtotal - discount;
    const dueNow = paymentMethod === 'sena_atelier' ? Math.round(total * 0.5) : total;
    return { subtotal, discount, total, dueNow };
  }, [course.price_ars, seats, paymentMethod]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedSessionId) {
      setError('Seleccioná una fecha disponible para continuar.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await api.createEnrollment({
        sessionId: selectedSessionId,
        fullName,
        email,
        phone,
        seats,
        experienceLevel,
        paymentMethod,
        notes,
      });
      setConfirmed(res.enrollment);
      onSuccess?.(res.enrollment);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos registrar tu inscripción.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
      <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E6DFD5] bg-[#FAF8F4] shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="no-print absolute right-4 top-4 z-10 rounded-full border border-[#E6DFD5] bg-white p-2 text-[#4A5755] transition hover:bg-[#F2EEE7] hover:text-[#1F2726]"
          aria-label="Cerrar"
        >
          <X className="h-5 w-5" />
        </button>

        {confirmed ? (
          <div className="p-6 sm:p-10">
            <div className="flex flex-col items-center text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#E2F2EE] text-[#2B5A52]">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#5B8C83]">
                Inscripción Confirmada
              </span>
              <h3 className="mt-2 font-display text-3xl font-semibold text-[#1F2726]">
                ¡Te esperamos en Lörien!
              </h3>
              <p className="mt-2 max-w-md text-sm text-[#4A5755]">
                Reservamos tu lugar en tiempo real. Guardá tu código de inscripción para consultar o
                gestionar tu reserva cuando quieras.
              </p>
            </div>

            <div className="mt-7 rounded-2xl border border-[#C9E6E0] bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFECE6] pb-4">
                <BrandLogo size="sm" />
                <div className="text-right">
                  <div className="text-[11px] uppercase tracking-[0.2em] text-[#5B8C83]">
                    Código de Reserva
                  </div>
                  <div className="font-mono text-xl font-bold text-[#1F2726]">
                    {confirmed.booking_code}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs text-[#6B7A77]">Propuesta</span>
                  <p className="font-semibold text-[#1F2726]">{confirmed.course_title || course.title}</p>
                  <p className="text-xs text-[#546B66]">{course.duration_label}</p>
                </div>
                <div>
                  <span className="text-xs text-[#6B7A77]">Fecha y Horario</span>
                  <p className="font-semibold capitalize text-[#1F2726]">
                    {confirmed.session_date ? formatLongDateES(confirmed.session_date) : ''}
                  </p>
                  <p className="text-xs text-[#546B66]">
                    {confirmed.start_time} a {confirmed.end_time} hs · {confirmed.seats}{' '}
                    {confirmed.seats === 1 ? 'cupo' : 'cupos'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#6B7A77]">Participante</span>
                  <p className="font-medium text-[#1F2726]">{confirmed.full_name}</p>
                  <p className="text-xs text-[#546B66]">
                    {confirmed.email} · {confirmed.phone}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-[#6B7A77]">Ubicación</span>
                  <p className="font-medium text-[#1F2726]">Atelier Lörien Cerámica</p>
                  <p className="text-xs text-[#546B66]">Capital Federal, Buenos Aires</p>
                </div>
              </div>

              <div className="mt-5 rounded-xl bg-[#F4F9F7] p-4">
                <div className="flex items-center justify-between text-xs text-[#4A5755]">
                  <span>Modalidad de pago</span>
                  <span className="font-medium text-[#1F2726]">
                    {paymentMethodLabel(confirmed.payment_method)}
                  </span>
                </div>
                {confirmed.discount_ars > 0 && (
                  <div className="mt-1.5 flex items-center justify-between text-xs text-[#395D56]">
                    <span>Descuento transferencia (10%)</span>
                    <span>- {formatARS(confirmed.discount_ars)}</span>
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between border-t border-[#D7EAE5] pt-2 text-sm font-semibold text-[#1F2726]">
                  <span>
                    {confirmed.payment_method === 'sena_atelier'
                      ? 'Seña a abonar ahora (50%)'
                      : 'Total a abonar'}
                  </span>
                  <span className="text-base">{formatARS(confirmed.amount_due_now_ars)}</span>
                </div>
                {confirmed.payment_method === 'sena_atelier' && (
                  <p className="mt-1 text-right text-[11px] text-[#546B66]">
                    Total del curso: {formatARS(confirmed.total_ars)} (saldo al inicio en el atelier)
                  </p>
                )}
              </div>

              <div className="mt-4 rounded-xl border border-dashed border-[#B7DCD4] bg-[#FAF8F4] p-4 text-xs text-[#4A5755]">
                <p className="font-semibold text-[#1F2726]">Datos para acreditar tu pago en ARS:</p>
                <p className="mt-1">
                  Alias: <strong className="text-[#1F2726]">LORIEN.CERAMICA.BA</strong> · Titular:
                  Lörien Atelier Cerámica CABA. Enviá el comprobante por Instagram (@lorien.ceramica) indicando tu código{' '}
                  <strong className="text-[#1F2726]">{confirmed.booking_code}</strong>.
                </p>
              </div>
            </div>

            <div className="no-print mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-full border border-[#D9D4CB] bg-white px-5 py-2.5 text-sm font-medium text-[#1F2726] transition hover:bg-[#F2EEE7]"
              >
                <Printer className="h-4 w-4" />
                Imprimir / Guardar PDF
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 rounded-full bg-[#1F2726] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#324240]"
              >
                Volver al Atelier
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 sm:p-8">
            <div className="pr-10">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E2F2EE] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#395D56]">
                <Sparkles className="h-3 w-3" />
                {course.category === 'taller'
                  ? 'Inscripción a Taller'
                  : course.category === 'servicio'
                  ? 'Reserva de Alquiler de Horno'
                  : 'Inscripción a Seminario'}
              </span>
              <h3 className="mt-2 font-display text-3xl font-semibold text-[#1F2726]">
                {course.title}
              </h3>
              <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#546B66]">
                <span>{course.duration_label}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#5B8C83]" /> Capital Federal, Buenos Aires
                </span>
              </p>
            </div>

            {openSessions.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-[#E6DFD5] bg-white p-6 text-center">
                <p className="font-medium text-[#1F2726]">
                  Todas las fechas actuales tienen el cupo completo.
                </p>
                <p className="mt-1 text-sm text-[#4A5755]">
                  Escribinos por Instagram (@lorien.ceramica) o explorá el calendario para ver nuevas cohortes en CABA.
                </p>
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                {/* 1. Fecha y Horario */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#546B66]">
                    1. Elegí tu fecha y horario
                  </label>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                    {openSessions.map((sess) => {
                      const selected = sess.id === selectedSessionId;
                      return (
                        <button
                          key={sess.id}
                          type="button"
                          onClick={() => {
                            setSelectedSessionId(sess.id);
                            setSeats((prev) => Math.min(prev, sess.available_seats));
                          }}
                          className={`rounded-2xl border p-3.5 text-left transition ${
                            selected
                              ? 'border-[#5B8C83] bg-[#EBF6F3] ring-1 ring-[#5B8C83]'
                              : 'border-[#E6DFD5] bg-white hover:border-[#B7DCD4]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-semibold capitalize text-[#1F2726]">
                              <Calendar className="h-3.5 w-3.5 text-[#5B8C83]" />
                              {formatLongDateES(sess.session_date).split(' de 20')[0]}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                sess.available_seats <= 2
                                  ? 'bg-[#F5E4DA] text-[#9A4E2F]'
                                  : 'bg-[#E2F2EE] text-[#2F5951]'
                              }`}
                            >
                              {sess.available_seats} {sess.available_seats === 1 ? 'cupo' : 'cupos'}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2 text-xs text-[#4A5755]">
                            <Clock className="h-3.5 w-3.5" />
                            {sess.start_time} a {sess.end_time} hs
                          </div>
                          {sess.schedule_note && (
                            <p className="mt-1 text-[11px] text-[#6B7A77]">{sess.schedule_note}</p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Cantidad de lugares y nivel */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#546B66]">
                      2. Cantidad de cupos
                    </label>
                    <div className="mt-2 flex items-center justify-between rounded-2xl border border-[#E6DFD5] bg-white px-4 py-2.5">
                      <span className="inline-flex items-center gap-2 text-sm text-[#4A5755]">
                        <Users className="h-4 w-4 text-[#5B8C83]" />
                        Lugares a reservar
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSeats((s) => Math.max(1, s - 1))}
                          className="h-7 w-7 rounded-full border border-[#DFDDD6] text-sm font-semibold hover:bg-[#F2EEE7]"
                        >
                          -
                        </button>
                        <span className="w-5 text-center font-semibold">{seats}</span>
                        <button
                          type="button"
                          onClick={() => setSeats((s) => Math.min(maxSeats, s + 1))}
                          className="h-7 w-7 rounded-full border border-[#DFDDD6] text-sm font-semibold hover:bg-[#F2EEE7]"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#546B66]">
                      Experiencia previa
                    </label>
                    <select
                      value={experienceLevel}
                      onChange={(e) => setExperienceLevel(e.target.value)}
                      className="mt-2 w-full rounded-2xl border border-[#E6DFD5] bg-white px-4 py-3 text-sm text-[#1F2726] focus:border-[#5B8C83] focus:outline-none"
                    >
                      <option>Sin experiencia previa</option>
                      <option>Hice algún taller recreativo</option>
                      <option>Nivel intermedio</option>
                      <option>Ceramista con experiencia</option>
                    </select>
                  </div>
                </div>

                {/* 3. Datos personales */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#546B66]">
                    3. Tus datos
                  </label>
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nombre y apellido *"
                      className="w-full rounded-2xl border border-[#E6DFD5] bg-white px-4 py-3 text-sm focus:border-[#5B8C83] focus:outline-none sm:col-span-2"
                    />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email *"
                      className="w-full rounded-2xl border border-[#E6DFD5] bg-white px-4 py-3 text-sm focus:border-[#5B8C83] focus:outline-none"
                    />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Teléfono de contacto (ej. 11 5555-1234) *"
                      className="w-full rounded-2xl border border-[#E6DFD5] bg-white px-4 py-3 text-sm focus:border-[#5B8C83] focus:outline-none"
                    />
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Comentarios opcionales (ej. restricción alimentaria para la merienda, si es un regalo...)"
                      className="w-full rounded-2xl border border-[#E6DFD5] bg-white px-4 py-3 text-sm focus:border-[#5B8C83] focus:outline-none sm:col-span-2"
                    />
                  </div>
                </div>

                {/* 4. Modalidad de pago */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-[0.16em] text-[#546B66]">
                    4. Modalidad de pago (ARS)
                  </label>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                    {[
                      {
                        id: 'transferencia' as const,
                        title: 'Transferencia',
                        badge: '10% OFF',
                        desc: 'CBU / Alias en ARS',
                        icon: Landmark,
                      },
                      {
                        id: 'sena_atelier' as const,
                        title: 'Seña 50%',
                        badge: 'Reservá hoy',
                        desc: 'Saldo en el atelier',
                        icon: Wallet,
                      },
                      {
                        id: 'mercadopago' as const,
                        title: 'Mercado Pago',
                        badge: 'Tarjetas',
                        desc: 'Link de pago ARS',
                        icon: CreditCard,
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const active = paymentMethod === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPaymentMethod(opt.id)}
                          className={`rounded-2xl border p-3 text-left transition ${
                            active
                              ? 'border-[#5B8C83] bg-[#EBF6F3] ring-1 ring-[#5B8C83]'
                              : 'border-[#E6DFD5] bg-white hover:border-[#B7DCD4]'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <Icon className="h-4 w-4 text-[#5B8C83]" />
                            <span className="rounded-full bg-[#E2F2EE] px-2 py-0.5 text-[10px] font-semibold text-[#2E5750]">
                              {opt.badge}
                            </span>
                          </div>
                          <div className="mt-2 text-sm font-semibold text-[#1F2726]">{opt.title}</div>
                          <div className="text-[11px] text-[#546B66]">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Resumen de inversión */}
                <div className="rounded-2xl border border-[#D4E9E4] bg-[#F1F9F7] p-4">
                  <div className="flex items-center justify-between text-xs text-[#4A5755]">
                    <span>
                      {formatARS(course.price_ars)} × {seats} {seats === 1 ? 'cupo' : 'cupos'}
                    </span>
                    <span>{formatARS(pricing.subtotal)}</span>
                  </div>
                  {pricing.discount > 0 && (
                    <div className="mt-1 flex items-center justify-between text-xs font-medium text-[#2F5951]">
                      <span>Descuento transferencia bancaria (10%)</span>
                      <span>- {formatARS(pricing.discount)}</span>
                    </div>
                  )}
                  <div className="mt-2.5 flex items-baseline justify-between border-t border-[#CDE4DF] pt-2.5">
                    <span className="text-sm font-semibold text-[#1F2726]">
                      {paymentMethod === 'sena_atelier' ? 'Abonás hoy (Seña 50%)' : 'Total a abonar'}
                    </span>
                    <span className="font-display text-2xl font-bold text-[#1F2726]">
                      {formatARS(pricing.dueNow)}
                    </span>
                  </div>
                  {paymentMethod === 'sena_atelier' && (
                    <p className="mt-1 text-right text-[11px] text-[#546B66]">
                      Total completo: {formatARS(pricing.total)} · Saldo restante al comenzar
                    </p>
                  )}
                </div>

                {error && (
                  <div className="flex items-center gap-2 rounded-2xl border border-[#E5B8A5] bg-[#FDF3EE] px-4 py-3 text-sm text-[#8F3F20]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-full border border-[#DFDDD6] bg-white px-5 py-3 text-sm font-medium text-[#4A5755] hover:bg-[#F2EEE7]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-full bg-[#1F2726] px-7 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#324240] disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4 text-[#C9E6E0]" />
                    {submitting ? 'Confirmando lugar...' : 'Confirmar Inscripción'}
                  </button>
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
