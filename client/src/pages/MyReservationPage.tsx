import { FormEvent, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Printer,
  Search,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Enrollment } from '../types';
import {
  formatARS,
  formatLongDateES,
  paymentMethodLabel,
  paymentStatusMeta,
} from '../lib/format';

export function MyReservationPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Enrollment[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function searchReservations(searchTerm: string) {
    if (!searchTerm.trim()) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await api.lookupEnrollments(searchTerm.trim());
      setResults(res.enrollments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al buscar reservas.');
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    searchReservations(query);
  }

  async function handleCancel(bookingCode: string) {
    const ok = window.confirm(
      `¿Seguro querés cancelar tu inscripción ${bookingCode}? Tus cupos volverán a quedar disponibles en el calendario.`
    );
    if (!ok) return;
    try {
      const res = await api.cancelEnrollment(bookingCode);
      setNotice(res.message);
      await searchReservations(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cancelar la reserva.');
    }
  }

  return (
    <div className="pb-20">
      <section className="border-b border-[#E6DFD5] celadon-halo py-14">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[#5B8C83]">
            Autogestión de Alumnos
          </span>
          <h1 className="mt-2 font-display text-4xl font-medium text-[#1F2726] sm:text-5xl">
            Consultá tu Inscripción
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm text-[#4A5755] sm:text-base">
            Ingresá tu código de reserva (por ejemplo{' '}
            <button
              type="button"
              onClick={() => {
                setQuery('LOR-2026-1042');
                searchReservations('LOR-2026-1042');
              }}
              className="font-mono font-semibold text-[#395D56] underline"
            >
              LOR-2026-1042
            </button>
            ) o el email con el que te inscribiste para ver tu comprobante o gestionar tu lugar.
          </p>

          <form
            onSubmit={handleSubmit}
            className="mx-auto mt-8 flex max-w-xl flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7A77]" />
              <input
                type="text"
                required
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Código LOR-2026-XXXX o tu email"
                className="w-full rounded-full border border-[#DFDDD6] bg-white py-3.5 pl-11 pr-5 text-sm shadow-xs focus:border-[#5B8C83] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="rounded-full bg-[#1F2726] px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[#324240] disabled:opacity-60"
            >
              {loading ? 'Buscando...' : 'Buscar reserva'}
            </button>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 pt-10 sm:px-6 lg:px-8">
        {error && (
          <div className="mb-6 flex items-center gap-2 rounded-2xl border border-[#E5B8A5] bg-[#FDF3EE] px-5 py-4 text-sm text-[#8F3F20]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-6 flex items-center gap-2 rounded-2xl border border-[#B7DCD4] bg-[#EBF6F3] px-5 py-4 text-sm text-[#28534B]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice}
          </div>
        )}

        {results && results.length === 0 && (
          <div className="rounded-3xl border border-[#E6DFD5] bg-white p-10 text-center">
            <h3 className="font-display text-3xl text-[#1F2726]">No encontramos reservas</h3>
            <p className="mt-2 text-sm text-[#546B66]">
              Verificá que el código o correo electrónico esté escrito exactamente como en tu
              inscripción.
            </p>
          </div>
        )}

        {results && results.length > 0 && (
          <div className="space-y-6">
            {results.map((item) => {
              const badge = paymentStatusMeta(item.payment_status);
              return (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-3xl border border-[#E6DFD5] bg-white shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE6] bg-[#FAF8F4] px-6 py-4">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-lg font-bold text-[#1F2726]">
                        {item.booking_code}
                      </span>
                      <span
                        className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <span className="text-xs text-[#6B7A77]">
                      {item.seats} {item.seats === 1 ? 'cupo reservado' : 'cupos reservados'}
                    </span>
                  </div>

                  <div className="p-6">
                    <h2 className="font-display text-3xl font-semibold text-[#1F2726]">
                      {item.course_title}
                    </h2>
                    <p className="text-xs text-[#546B66]">{item.duration_label}</p>

                    <div className="mt-5 grid gap-4 rounded-2xl bg-[#FAF8F4] p-4 text-sm sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 capitalize font-medium text-[#1F2726]">
                          <Calendar className="h-4 w-4 text-[#5B8C83]" />
                          {item.session_date ? formatLongDateES(item.session_date) : ''}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-[#4A5755]">
                          <Clock className="h-4 w-4 text-[#5B8C83]" />
                          {item.start_time} a {item.end_time} hs
                        </div>
                        <div className="flex items-center gap-2 text-xs text-[#4A5755]">
                          <MapPin className="h-4 w-4 text-[#5B8C83]" />
                          {item.location || 'Atelier Lörien — Capital Federal, Buenos Aires'}
                        </div>
                      </div>

                      <div className="space-y-1 text-xs text-[#4A5755] sm:text-right">
                        <div className="font-medium text-[#1F2726]">{item.full_name}</div>
                        <div>{item.email}</div>
                        <div>{item.phone}</div>
                        <div className="pt-1 font-semibold text-[#395D56]">
                          {paymentMethodLabel(item.payment_method)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#EFECE6] pt-4">
                      <div>
                        <span className="text-xs text-[#6B7A77]">Total de la inscripción</span>
                        <div className="font-display text-3xl font-bold text-[#1F2726]">
                          {formatARS(item.total_ars)}
                        </div>
                      </div>

                      <div className="no-print flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#DFDDD6] bg-white px-4 py-2 text-xs font-semibold text-[#1F2726] hover:bg-[#F2EEE7]"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Imprimir comprobante
                        </button>
                        {item.payment_status !== 'cancelado' && (
                          <button
                            type="button"
                            onClick={() => handleCancel(item.booking_code)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5B8A5] bg-[#FDF3EE] px-4 py-2 text-xs font-semibold text-[#9A3E20] hover:bg-[#FAE6DC]"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancelar reserva
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
