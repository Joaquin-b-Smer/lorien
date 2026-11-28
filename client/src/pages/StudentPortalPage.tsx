import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import type { ClassAttendance, RescheduleOption, StudentPortalResponse } from '../types';
import {
  attendanceStatusMeta,
  formatCountdownHours,
  formatDateES,
  formatLongDateES,
} from '../lib/format';
import { BrandLogo } from '../components/BrandLogo';

export function StudentPortalPage() {
  const [token, setToken] = useState<string>(() => sessionStorage.getItem('lorien_student_token') || '');
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register (Activate Account) form
  const [regEmail, setRegEmail] = useState('');
  const [regBookingCode, setRegBookingCode] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPassword2, setRegPassword2] = useState('');

  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Portal data
  const [portal, setPortal] = useState<StudentPortalResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(
    null
  );
  const [busyId, setBusyId] = useState<number | null>(null);

  // Cancel confirmation modal
  const [cancelTarget, setCancelTarget] = useState<ClassAttendance | null>(null);

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<ClassAttendance | null>(null);
  const [rescheduleOptions, setRescheduleOptions] = useState<RescheduleOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [rescheduling, setRescheduling] = useState(false);

  async function loadPortal(activeToken: string) {
    setLoading(true);
    try {
      const data = await api.studentMe(activeToken);
      setPortal(data);
    } catch {
      sessionStorage.removeItem('lorien_student_token');
      setToken('');
      setPortal(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (token) {
      loadPortal(token);
    }
  }, [token]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await api.studentLogin({ email: loginEmail, password: loginPassword });
      sessionStorage.setItem('lorien_student_token', res.token);
      setToken(res.token);
      setLoginPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No pudimos iniciar sesión.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    if (regPassword !== regPassword2) {
      setAuthError('Las contraseñas no coinciden.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await api.studentRegister({
        email: regEmail,
        bookingCode: regBookingCode,
        password: regPassword,
      });
      sessionStorage.setItem('lorien_student_token', res.token);
      setToken(res.token);
      setFeedback({ type: 'success', text: res.message });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'No pudimos activar tu cuenta.');
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem('lorien_student_token');
    setToken('');
    setPortal(null);
    setFeedback(null);
  }

  async function handleConfirm(att: ClassAttendance) {
    setBusyId(att.id);
    setFeedback(null);
    try {
      const res = await api.studentConfirmAttendance(token, att.id);
      setFeedback({ type: 'success', text: res.message });
      await loadPortal(token);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No pudimos confirmar tu asistencia.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function executeCancel(att: ClassAttendance) {
    setBusyId(att.id);
    setFeedback(null);
    try {
      const res = await api.studentCancelAttendance(token, att.id);
      setCancelTarget(null);
      setFeedback({
        type: res.outcome === 'reprogramable' ? 'success' : 'warning',
        text: res.message,
      });
      await loadPortal(token);
    } catch (err) {
      setCancelTarget(null);
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No pudimos cancelar el turno.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function openRescheduleModal(att: ClassAttendance) {
    setRescheduleTarget(att);
    setSelectedSessionId(null);
    setLoadingOptions(true);
    try {
      const res = await api.studentRescheduleOptions(token, att.id);
      setRescheduleOptions(res.options);
      if (res.options.length > 0) {
        setSelectedSessionId(res.options[0].id);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error cargando turnos disponibles.',
      });
      setRescheduleTarget(null);
    } finally {
      setLoadingOptions(false);
    }
  }

  async function confirmReschedule() {
    if (!rescheduleTarget || !selectedSessionId) return;
    setRescheduling(true);
    try {
      const res = await api.studentReschedule(token, rescheduleTarget.id, selectedSessionId);
      setRescheduleTarget(null);
      setFeedback({ type: 'success', text: res.message });
      await loadPortal(token);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'No pudimos reprogramar el turno.',
      });
    } finally {
      setRescheduling(false);
    }
  }

  const stats = useMemo(() => {
    const list = portal?.attendances || [];
    return {
      confirmadas: list.filter((a) => a.status === 'confirmada').length,
      pendientes: list.filter((a) => a.status === 'pendiente').length,
      reprogramables: list.filter((a) => a.status === 'cancelada_reprogramable').length,
      perdidas: list.filter((a) => a.status === 'perdida').length,
    };
  }, [portal]);

  // --- UNAUTHENTICATED VIEW ---
  if (!token) {
    return (
      <div className="min-h-[80vh] celadon-halo px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-5xl items-center gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B7DCD4] bg-white/90 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[#395D56]">
              <UserCheck className="h-3.5 w-3.5 text-[#5B8C83]" />
              Exclusivo Alumnas Inscriptas y Pagadas
            </span>
            <h1 className="font-display text-4xl font-medium leading-tight text-[#1F2726] sm:text-5xl">
              Portal de Asistencia y Reprogramación
            </h1>
            <p className="text-sm leading-relaxed text-[#4A5755] sm:text-base">
              Si ya te inscribiste y abonaste tu taller o seminario en{' '}
              <strong className="text-[#1F2726]">Lörien Cerámica</strong>, ingresá con tu usuario y
              contraseña para confirmar asistencia en cada turno o reprogramar tu clase.
            </p>

            <div className="rounded-2xl border border-[#C9E6E0] bg-white/90 p-5 space-y-2.5 text-sm text-[#394745]">
              <div className="flex items-center gap-2 font-semibold text-[#1F2726]">
                <Clock className="h-4 w-4 text-[#5B8C83]" />
                Política de Asistencia y Cancelación (3 horas)
              </div>
              <p className="text-xs leading-relaxed text-[#4A5755]">
                • Confirmá tu asistencia antes de cada clase para tener tu torno o mesa lista.
                <br />• Podés cancelar hasta <strong>3 horas antes</strong> del inicio del turno
                para liberar tu lugar y <strong>reprogramar la clase</strong> en otro horario
                disponible.
                <br />• Si cancelás con menos de 3 horas de anticipación o no te presentás,{' '}
                <strong className="text-[#9A3E20]">la clase se considerará perdida</strong>.
              </p>
            </div>

            <div className="rounded-2xl border border-dashed border-[#B7DCD4] bg-[#F1F9F7] p-4 text-xs text-[#395D56]">
              <div className="font-semibold text-[#1F2726]">Cuentas de prueba (inscripción pagada):</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setLoginEmail('julieta.pereyra@gmail.com');
                    setLoginPassword('ceramica2026');
                  }}
                  className="rounded-full bg-white px-3 py-1 font-medium text-[#1F2726] shadow-2xs border border-[#C9E6E0] hover:bg-[#E2F2EE]"
                >
                  Usar Julieta (Taller 4 clases)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setLoginEmail('lucia.f.ceramica@gmail.com');
                    setLoginPassword('ceramica2026');
                  }}
                  className="rounded-full bg-white px-3 py-1 font-medium text-[#1F2726] shadow-2xs border border-[#C9E6E0] hover:bg-[#E2F2EE]"
                >
                  Usar Lucía (Seminario)
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-[#546B66]">
                Contraseña demo: <code className="font-semibold text-[#1F2726]">ceramica2026</code>
              </p>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-3xl border border-[#DFDDD6] bg-white p-7 shadow-xl sm:p-8">
              <div className="flex justify-center">
                <BrandLogo size="md" showText={false} />
              </div>

              <div className="mt-5 grid grid-cols-2 rounded-full bg-[#F2EEE7] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setAuthError('');
                  }}
                  className={`rounded-full py-2 text-xs font-semibold transition sm:text-sm ${
                    authTab === 'login' ? 'bg-[#1F2726] text-white' : 'text-[#4A5755]'
                  }`}
                >
                  Iniciar Sesión
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setAuthError('');
                  }}
                  className={`rounded-full py-2 text-xs font-semibold transition sm:text-sm ${
                    authTab === 'register' ? 'bg-[#1F2726] text-white' : 'text-[#4A5755]'
                  }`}
                >
                  Activar mi Cuenta
                </button>
              </div>

              {authTab === 'login' ? (
                <form onSubmit={handleLogin} className="mt-6 space-y-4">
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#546B66]">
                      Usuario (Email de inscripción)
                    </label>
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7A77]" />
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="alumna@email.com"
                        className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] py-3 pl-10 pr-4 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold uppercase tracking-[0.14em] text-[#546B66]">
                      Contraseña
                    </label>
                    <div className="relative mt-1.5">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7A77]" />
                      <input
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Tu contraseña"
                        className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] py-3 pl-10 pr-4 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {authError && (
                    <div className="flex items-start gap-2 rounded-2xl border border-[#E5B8A5] bg-[#FDF3EE] px-4 py-3 text-xs text-[#8F3F20]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{authError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full rounded-full bg-[#1F2726] py-3.5 text-sm font-semibold text-white transition hover:bg-[#324240] disabled:opacity-60"
                  >
                    {authLoading ? 'Verificando acceso...' : 'Ingresar a mis Turnos'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="mt-6 space-y-3.5">
                  <p className="text-xs text-[#546B66]">
                    Si ya abonaste tu inscripción y es tu primera vez en el portal, creá tu
                    contraseña usando el email y el código de reserva (<code className="font-mono">LOR-...</code>).
                  </p>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7A77]" />
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="Email de tu inscripción *"
                      className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] py-3 pl-10 pr-4 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7A77]" />
                    <input
                      type="text"
                      required
                      value={regBookingCode}
                      onChange={(e) => setRegBookingCode(e.target.value)}
                      placeholder="Código de reserva (ej. LOR-2026-1042) *"
                      className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] py-3 pl-10 pr-4 text-sm uppercase focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Elegí tu contraseña *"
                      className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={regPassword2}
                      onChange={(e) => setRegPassword2(e.target.value)}
                      placeholder="Repetí contraseña *"
                      className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {authError && (
                    <div className="flex items-start gap-2 rounded-2xl border border-[#E5B8A5] bg-[#FDF3EE] px-4 py-3 text-xs text-[#8F3F20]">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{authError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full rounded-full bg-[#1F2726] py-3.5 text-sm font-semibold text-white transition hover:bg-[#324240] disabled:opacity-60"
                  >
                    {authLoading ? 'Activando cuenta...' : 'Activar Cuenta y Entrar'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED STUDENT DASHBOARD ---
  return (
    <div className="pb-20">
      <section className="border-b border-[#E6DFD5] bg-[#1F2726] py-10 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#C9E6E0]">
              Portal de Alumnas · Lörien Cerámica
            </span>
            <h1 className="mt-1 font-display text-4xl font-medium">
              Hola, {portal?.student.fullName || 'Alumna'}
            </h1>
            <p className="mt-1 text-xs text-[#B9C7C4]">{portal?.student.email}</p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadPortal(token)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#3E514E] bg-[#283432] px-4 py-2 text-xs font-medium text-[#E2F2EE] hover:bg-[#324240]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C9E6E0] px-4 py-2 text-xs font-semibold text-[#1F2726] hover:bg-[#E2F2EE]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Cerrar sesión
            </button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8 space-y-7">
        {/* Policy Banner */}
        <div className="flex flex-col gap-3 rounded-3xl border border-[#C9E6E0] bg-[#F1F9F7] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#395D56]" />
            <div className="text-sm text-[#2A423E]">
              <strong className="text-[#1F2726]">Regla de asistencia y cancelación (3 horas):</strong>{' '}
              {portal?.policy.description}
            </div>
          </div>
        </div>

        {/* Feedback banner */}
        {feedback && (
          <div
            className={`flex items-start gap-2.5 rounded-2xl border px-5 py-4 text-sm ${
              feedback.type === 'success'
                ? 'border-[#B7DCD4] bg-[#EBF6F3] text-[#28534B]'
                : feedback.type === 'warning'
                ? 'border-[#E5B8A5] bg-[#FDF3EE] text-[#8F3F20]'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* KPI Summary */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#E6DFD5] bg-white p-4">
            <div className="text-xs text-[#546B66]">Asistencias confirmadas</div>
            <div className="mt-1 font-display text-3xl font-bold text-[#28534B]">
              {stats.confirmadas}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E6DFD5] bg-white p-4">
            <div className="text-xs text-[#546B66]">Por confirmar</div>
            <div className="mt-1 font-display text-3xl font-bold text-[#7D561E]">
              {stats.pendientes}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E6DFD5] bg-white p-4">
            <div className="text-xs text-[#546B66]">Para reprogramar</div>
            <div className="mt-1 font-display text-3xl font-bold text-[#2C4A6E]">
              {stats.reprogramables}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E6DFD5] bg-white p-4">
            <div className="text-xs text-[#546B66]">Clases perdidas</div>
            <div className="mt-1 font-display text-3xl font-bold text-[#9A3E20]">
              {stats.perdidas}
            </div>
          </div>
        </div>

        {/* Turnos / Classes List */}
        <div>
          <h2 className="font-display text-3xl font-semibold text-[#1F2726]">
            Mis Turnos y Confirmación de Asistencia
          </h2>
          <p className="mt-1 text-sm text-[#546B66]">
            Gestioná cada clase de tus talleres y seminarios abonados.
          </p>

          <div className="mt-5 space-y-4">
            {(portal?.attendances || []).length === 0 ? (
              <div className="rounded-3xl border border-[#E6DFD5] bg-white p-10 text-center text-sm text-[#546B66]">
                Aún no hay clases programadas asociadas a tus inscripciones pagadas.
              </div>
            ) : (
              (portal?.attendances || []).map((att) => {
                const badge = attendanceStatusMeta(att.status);
                const isBusy = busyId === att.id;

                return (
                  <article
                    key={att.id}
                    className="rounded-3xl border border-[#E6DFD5] bg-white p-5 shadow-xs transition hover:border-[#C9E6E0] sm:p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#F2EEE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#4A5755]">
                            {att.course_category === 'taller'
                              ? `Clase ${att.class_number} de 4`
                              : 'Seminario Único'}
                          </span>
                          <span
                            className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          {att.rescheduled_from_id && (
                            <span className="rounded-full bg-[#E8EEF5] px-2.5 py-0.5 text-[11px] font-medium text-[#2C4A6E]">
                              Turno reprogramado
                            </span>
                          )}
                        </div>

                        <h3 className="font-display text-2xl font-semibold text-[#1F2726] sm:text-3xl">
                          {att.course_title}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4A5755]">
                          <span className="inline-flex items-center gap-1.5 capitalize font-semibold text-[#1F2726]">
                            <Calendar className="h-3.5 w-3.5 text-[#5B8C83]" />
                            {formatLongDateES(att.scheduled_date)}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-[#5B8C83]" />
                            {att.start_time} a {att.end_time} hs
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-[#5B8C83]" />
                            Capital Federal, Buenos Aires
                          </span>
                        </div>

                        {att.notes && (
                          <p className="pt-1 text-xs italic text-[#546B66]">{att.notes}</p>
                        )}
                      </div>

                      {/* Right side countdown & action buttons */}
                      <div className="flex flex-col items-start gap-2.5 sm:items-end">
                        {(att.status === 'pendiente' || att.status === 'confirmada') && (
                          <div
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                              att.hours_until_class >= 3
                                ? 'bg-[#F1F9F7] text-[#2F5951]'
                                : 'bg-[#FDF3EE] text-[#9A3E20]'
                            }`}
                          >
                            <Clock className="h-3.5 w-3.5" />
                            {formatCountdownHours(att.hours_until_class)}
                            {att.hours_until_class > 0 && (
                              <span>
                                ·{' '}
                                {att.hours_until_class >= 3
                                  ? 'Reprogramable'
                                  : 'Ventana de 3 hs cerrada'}
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {att.can_confirm && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleConfirm(att)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#324240] disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-4 w-4 text-[#C9E6E0]" />
                              Confirmar Asistencia
                            </button>
                          )}

                          {att.can_cancel_with_reschedule && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setCancelTarget(att)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#DFDDD6] bg-white px-4 py-2.5 text-xs font-semibold text-[#4A5755] transition hover:border-[#5B8C83] hover:text-[#1F2726]"
                            >
                              <CalendarClock className="h-4 w-4 text-[#5B8C83]" />
                              Cancelar y Reprogramar
                            </button>
                          )}

                          {att.will_forfeit_if_cancelled && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setCancelTarget(att)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5B8A5] bg-[#FDF3EE] px-4 py-2.5 text-xs font-semibold text-[#9A3E20] hover:bg-[#FAE6DC]"
                            >
                              <XCircle className="h-4 w-4" />
                              Cancelar (&lt; 3 hs · Clase perdida)
                            </button>
                          )}

                          {att.can_reschedule && (
                            <button
                              type="button"
                              onClick={() => openRescheduleModal(att)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#2C4A6E] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#223A57]"
                            >
                              <Sparkles className="h-4 w-4 text-[#C9E6E0]" />
                              Elegir Nuevo Turno
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Cancel Confirmation Modal (distinguishes >=3h vs <3h!) */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-2xl sm:p-7">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-[#546B66] hover:bg-[#F2EEE7]"
            >
              <X className="h-5 w-5" />
            </button>

            {cancelTarget.can_cancel_with_reschedule ? (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E2F2EE] text-[#28534B]">
                  <CalendarClock className="h-6 w-6" />
                </div>
                <h3 className="mt-4 font-display text-3xl font-semibold text-[#1F2726]">
                  Cancelar para reprogramar
                </h3>
                <p className="mt-2 text-sm text-[#4A5755]">
                  Estás cancelando tu turno del{' '}
                  <strong className="capitalize text-[#1F2726]">
                    {formatDateES(cancelTarget.scheduled_date)} a las {cancelTarget.start_time} hs
                  </strong>{' '}
                  con más de 3 horas de anticipación.
                </p>
                <div className="mt-4 rounded-2xl bg-[#F1F9F7] p-3.5 text-xs text-[#28534B]">
                  No perdés tu clase: apenas confirmes, se habilitará el botón para elegir un nuevo
                  turno disponible en Lörien.
                </div>
              </>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FAE6DC] text-[#9A3E20]">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <h3 className="mt-4 font-display text-3xl font-semibold text-[#9A3E20]">
                  Atención: perderás esta clase
                </h3>
                <p className="mt-2 text-sm text-[#4A5755]">
                  Faltan menos de <strong>3 horas</strong> para tu turno del{' '}
                  <strong className="capitalize text-[#1F2726]">
                    {formatDateES(cancelTarget.scheduled_date)} a las {cancelTarget.start_time} hs
                  </strong>
                  .
                </p>
                <div className="mt-4 rounded-2xl border border-[#E5B8A5] bg-[#FDF3EE] p-3.5 text-xs text-[#8F3F20]">
                  Según el reglamento del atelier, al cancelar fuera del plazo de 3 horas{' '}
                  <strong>la clase se dará por perdida y no podrá reprogramarse</strong>.
                </div>
              </>
            )}

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-full border border-[#DFDDD6] px-4 py-2.5 text-xs font-semibold text-[#4A5755]"
              >
                Volver atrás
              </button>
              <button
                type="button"
                disabled={busyId === cancelTarget.id}
                onClick={() => executeCancel(cancelTarget)}
                className={`rounded-full px-5 py-2.5 text-xs font-semibold text-white ${
                  cancelTarget.can_cancel_with_reschedule
                    ? 'bg-[#1F2726] hover:bg-[#324240]'
                    : 'bg-[#9A3E20] hover:bg-[#7F3219]'
                }`}
              >
                {busyId === cancelTarget.id
                  ? 'Procesando...'
                  : cancelTarget.can_cancel_with_reschedule
                  ? 'Confirmar y habilitar reprogramación'
                  : 'Entiendo, cancelar igual'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reschedule Picker Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
          <div className="relative max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#E6DFD5] bg-[#FAF8F4] p-6 shadow-2xl sm:p-8">
            <button
              type="button"
              onClick={() => setRescheduleTarget(null)}
              className="absolute right-4 top-4 rounded-full border border-[#E6DFD5] bg-white p-2 text-[#546B66]"
            >
              <X className="h-5 w-5" />
            </button>

            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#5B8C83]">
              Reprogramar Clase
            </span>
            <h3 className="mt-1 font-display text-3xl font-semibold text-[#1F2726]">
              Elegí tu nuevo turno disponible
            </h3>
            <p className="mt-1 text-xs text-[#546B66]">
              Recuperando clase de <strong>{rescheduleTarget.course_title}</strong> (turno original{' '}
              {formatDateES(rescheduleTarget.scheduled_date)}).
            </p>

            {loadingOptions ? (
              <div className="mt-6 h-40 animate-pulse rounded-2xl bg-white" />
            ) : rescheduleOptions.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-[#E6DFD5] bg-white p-6 text-center text-sm text-[#546B66]">
                No hay otros turnos con cupo libre en este momento. Escribinos por WhatsApp para
                coordinar una fecha especial.
              </div>
            ) : (
              <div className="mt-5 space-y-2.5">
                {rescheduleOptions.map((opt) => {
                  const selected = selectedSessionId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedSessionId(opt.id)}
                      className={`w-full rounded-2xl border p-4 text-left transition ${
                        selected
                          ? 'border-[#5B8C83] bg-[#EBF6F3] ring-1 ring-[#5B8C83]'
                          : 'border-[#E6DFD5] bg-white hover:border-[#B7DCD4]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold capitalize text-[#1F2726]">
                          {formatLongDateES(opt.session_date)} · {opt.start_time} a {opt.end_time} hs
                        </span>
                        <span className="rounded-full bg-[#E2F2EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#28534B]">
                          {opt.available_seats} {opt.available_seats === 1 ? 'lugar' : 'lugares'}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#546B66]">
                        <span>{opt.course_title}</span>
                        {opt.same_course && (
                          <span className="rounded-full bg-[#C9E6E0] px-2 py-0.5 text-[10px] font-semibold text-[#1F2726]">
                            Mismo taller
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="rounded-full border border-[#DFDDD6] bg-white px-5 py-2.5 text-xs font-semibold text-[#4A5755]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!selectedSessionId || rescheduling}
                onClick={confirmReschedule}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#324240] disabled:opacity-40"
              >
                <CheckCircle2 className="h-4 w-4 text-[#C9E6E0]" />
                {rescheduling ? 'Reprogramando...' : 'Confirmar Nuevo Turno'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
