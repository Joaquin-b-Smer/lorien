import { FormEvent, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  Download,
  Lock,
  LogOut,
  PartyPopper,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  AdminKpis,
  CelebrationPackage,
  CelebrationRequest,
  ClassAttendance,
  Course,
  CourseCategory,
  Enrollment,
  Session,
} from '../types';
import {
  attendanceStatusMeta,
  categoryLabel,
  celebrationStatusMeta,
  formatARS,
  formatDateES,
  paymentMethodLabel,
  paymentStatusMeta,
} from '../lib/format';
import { BrandLogo } from '../components/BrandLogo';
import { ImagePickerField } from '../components/ImagePickerField';
import { CelebrationConfigPanel } from '../components/CelebrationConfigPanel';

type AdminTab = 'inscripciones' | 'asistencias' | 'talleres' | 'celebraciones' | 'config_celebraciones';

interface CourseFormState {
  id: number | null;
  title: string;
  category: CourseCategory;
  technique: string;
  level: string;
  priceArs: string;
  durationLabel: string;
  instructor: string;
  instructorRole: string;
  shortDescription: string;
  description: string;
  imageUrl: string;
  includesText: string;
  featured: boolean;
}

const emptyCourseForm: CourseFormState = {
  id: null,
  title: '',
  category: 'seminario',
  technique: 'Modelado Manual',
  level: 'Todos los niveles',
  priceArs: '48000',
  durationLabel: 'Jornada única · 3 hs',
  instructor: 'Sofía Mendizábal',
  instructorRole: 'Docente Atelier Lörien',
  shortDescription: '',
  description: '',
  imageUrl: '/images/workshop-handbuilding.jpg',
  includesText:
    'Arcilla gres de alta temperatura y herramientas\nEsmaltes exclusivos del atelier y doble horneada\nMerienda artesanal e infusiones',
  featured: false,
};

interface CelebrationPkgFormState {
  id: number | null;
  label: string;
  tagline: string;
  description: string;
  basePricePerPersonArs: string;
  imageUrl: string;
  availableDatesNote: string;
  active: boolean;
}

const emptyPkgForm: CelebrationPkgFormState = {
  id: null,
  label: '',
  tagline: '',
  description: '',
  basePricePerPersonArs: '36000',
  imageUrl: '/images/celebration-event.jpg',
  availableDatesNote: 'Viernes, Sábados y Domingos · A coordinar',
  active: true,
};

export function AdminPage() {
  const [token, setToken] = useState<string>(() => sessionStorage.getItem('lorien_admin_token') || '');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<AdminTab>('talleres');
  const [kpis, setKpis] = useState<AdminKpis | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [attendances, setAttendances] = useState<ClassAttendance[]>([]);
  const [celebrationPackages, setCelebrationPackages] = useState<CelebrationPackage[]>([]);
  const [celebrations, setCelebrations] = useState<CelebrationRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');

  // Course Create / Edit Modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [courseForm, setCourseForm] = useState<CourseFormState>(emptyCourseForm);
  const [savingCourse, setSavingCourse] = useState(false);

  // Add Session inline form
  const [sessionCourseId, setSessionCourseId] = useState<number | null>(null);
  const [newSession, setNewSession] = useState({
    sessionDate: '',
    startTime: '18:30',
    endTime: '21:00',
    scheduleNote: 'Nueva fecha abierta',
    capacity: '10',
  });

  // Edit Session modal
  const [editingSession, setEditingSession] = useState<{
    id: number;
    courseTitle: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    scheduleNote: string;
    capacity: string;
  } | null>(null);

  // Celebration Package Create / Edit Modal
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [pkgForm, setPkgForm] = useState<CelebrationPkgFormState>(emptyPkgForm);
  const [savingPkg, setSavingPkg] = useState(false);

  // Edit Celebration Request Modal
  const [editingRequest, setEditingRequest] = useState<{
    id: number;
    requestCode: string;
    eventTitle: string;
    preferredDate: string;
    preferredTime: string;
    guestsCount: string;
    estimatedTotalArs: string;
    status: string;
    adminNotes: string;
  } | null>(null);

  // Delete Enrollment Confirmation Modal
  const [deletingEnrollment, setDeletingEnrollment] = useState<Enrollment | null>(null);
  const [deletingEnrollmentBusy, setDeletingEnrollmentBusy] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  }

  async function loadAll(activeToken: string) {
    setLoading(true);
    try {
      const [dash, cRes, eRes, aRes, pkgRes, celRes] = await Promise.all([
        api.adminDashboard(activeToken),
        api.adminCourses(activeToken),
        api.adminEnrollments(activeToken),
        api.adminAttendances(activeToken),
        api.adminCelebrationPackages(activeToken),
        api.adminCelebrations(activeToken),
      ]);
      setKpis(dash.kpis);
      setCourses(cRes.courses);
      setEnrollments(eRes.enrollments);
      setAttendances(aRes.attendances);
      setCelebrationPackages(pkgRes.packages);
      setCelebrations(celRes.requests);
    } catch {
      sessionStorage.removeItem('lorien_admin_token');
      setToken('');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (token) {
      loadAll(token);
    }
  }, [token]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError('');
    try {
      const res = await api.adminLogin(password);
      sessionStorage.setItem('lorien_admin_token', res.token);
      setToken(res.token);
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Error de autenticación');
    } finally {
      setLoggingIn(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem('lorien_admin_token');
    setToken('');
  }

  // --- Enrollment actions ---
  async function handleEnrollmentStatus(id: number, paymentStatus: string) {
    try {
      await api.adminUpdateEnrollment(token, id, paymentStatus);
      showToast(
        paymentStatus === 'pagado'
          ? 'Inscripción marcada como Pagada — Se habilitaron sus turnos en el Portal de Alumnas.'
          : 'Estado de inscripción actualizado.'
      );
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo actualizar.');
    }
  }

  async function confirmDeleteEnrollment() {
    if (!deletingEnrollment) return;
    setDeletingEnrollmentBusy(true);
    try {
      const res = await api.adminDeleteEnrollment(token, deletingEnrollment.id);
      setDeletingEnrollment(null);
      showToast(res.message);
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo eliminar la inscripción.');
    } finally {
      setDeletingEnrollmentBusy(false);
    }
  }

  // --- Course CRUD ---
  function openNewCourseModal() {
    setCourseForm(emptyCourseForm);
    setCourseModalOpen(true);
  }

  function openEditCourseModal(c: Course) {
    setCourseForm({
      id: c.id,
      title: c.title,
      category: c.category,
      technique: c.technique,
      level: c.level,
      priceArs: String(c.price_ars),
      durationLabel: c.duration_label,
      instructor: c.instructor,
      instructorRole: c.instructor_role,
      shortDescription: c.short_description,
      description: c.description,
      imageUrl: c.image_url,
      includesText: (c.includes || []).join('\n'),
      featured: c.featured,
    });
    setCourseModalOpen(true);
  }

  async function handleSaveCourse(e: FormEvent) {
    e.preventDefault();
    setSavingCourse(true);
    try {
      const payload = {
        title: courseForm.title,
        category: courseForm.category,
        technique: courseForm.technique,
        level: courseForm.level,
        priceArs: Number(courseForm.priceArs),
        durationLabel: courseForm.durationLabel,
        instructor: courseForm.instructor,
        instructorRole: courseForm.instructorRole,
        shortDescription: courseForm.shortDescription,
        description: courseForm.description || courseForm.shortDescription,
        imageUrl: courseForm.imageUrl,
        includes: courseForm.includesText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        featured: courseForm.featured,
      };

      if (courseForm.id) {
        const res = await api.adminUpdateCourse(token, courseForm.id, payload);
        setCourses((prev) => prev.map((c) => (c.id === res.course.id ? res.course : c)));
        showToast('Propuesta actualizada correctamente.');
      } else {
        const res = await api.adminCreateCourse(token, payload);
        setCourses((prev) => [res.course, ...prev]);
        showToast('Nueva propuesta creada y publicada.');
      }
      setCourseModalOpen(false);
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error al guardar propuesta.');
    } finally {
      setSavingCourse(false);
    }
  }

  async function handleDeleteCourse(course: Course) {
    const ok = window.confirm(
      `¿Eliminar definitivamente "${course.title}" y todas sus fechas asociadas? Esta acción no se puede deshacer.`
    );
    if (!ok) return;
    try {
      const res = await api.adminDeleteCourse(token, course.id);
      showToast(res.message);
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  }

  async function handleToggleCourse(course: Course, field: 'active' | 'featured') {
    await api.adminUpdateCourse(token, course.id, { [field]: !course[field] });
    showToast('Propuesta actualizada.');
    await loadAll(token);
  }

  // --- Sessions CRUD ---
  async function handleAddSession(e: FormEvent) {
    e.preventDefault();
    if (!sessionCourseId) return;
    try {
      await api.adminAddSession(token, sessionCourseId, {
        sessionDate: newSession.sessionDate,
        startTime: newSession.startTime,
        endTime: newSession.endTime,
        scheduleNote: newSession.scheduleNote,
        capacity: Number(newSession.capacity) || 10,
      });
      setSessionCourseId(null);
      setNewSession({
        sessionDate: '',
        startTime: '18:30',
        endTime: '21:00',
        scheduleNote: 'Nueva fecha abierta',
        capacity: '10',
      });
      showToast('Nueva fecha agregada al calendario.');
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error al agregar fecha.');
    }
  }

  function openEditSessionModal(courseTitle: string, s: Session) {
    setEditingSession({
      id: s.id,
      courseTitle,
      sessionDate: s.session_date,
      startTime: s.start_time,
      endTime: s.end_time,
      scheduleNote: s.schedule_note,
      capacity: String(s.capacity),
    });
  }

  async function handleSaveSessionEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingSession) return;
    try {
      await api.adminUpdateSession(token, editingSession.id, {
        sessionDate: editingSession.sessionDate,
        startTime: editingSession.startTime,
        endTime: editingSession.endTime,
        scheduleNote: editingSession.scheduleNote,
        capacity: Number(editingSession.capacity) || 10,
      });
      setEditingSession(null);
      showToast('Fecha y horarios actualizados.');
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error al modificar la fecha.');
    }
  }

  async function handleDeleteSession(sessionId: number) {
    const ok = window.confirm('¿Eliminar esta fecha del calendario?');
    if (!ok) return;
    try {
      const res = await api.adminDeleteSession(token, sessionId);
      showToast(res.message);
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo eliminar la fecha.');
    }
  }

  // --- Celebration Packages CRUD ---
  function openNewPkgModal() {
    setPkgForm(emptyPkgForm);
    setPkgModalOpen(true);
  }

  function openEditPkgModal(pkg: CelebrationPackage) {
    setPkgForm({
      id: pkg.id,
      label: pkg.label,
      tagline: pkg.tagline,
      description: pkg.description,
      basePricePerPersonArs: String(pkg.base_price_per_person_ars),
      imageUrl: pkg.image_url,
      availableDatesNote: pkg.available_dates_note,
      active: pkg.active,
    });
    setPkgModalOpen(true);
  }

  async function handleSavePkg(e: FormEvent) {
    e.preventDefault();
    setSavingPkg(true);
    try {
      const payload = {
        label: pkgForm.label,
        tagline: pkgForm.tagline,
        description: pkgForm.description,
        basePricePerPersonArs: Number(pkgForm.basePricePerPersonArs),
        imageUrl: pkgForm.imageUrl,
        availableDatesNote: pkgForm.availableDatesNote,
        active: pkgForm.active,
      };
      if (pkgForm.id) {
        await api.adminUpdateCelebrationPackage(token, pkgForm.id, payload);
        showToast('Propuesta de celebración modificada.');
      } else {
        await api.adminCreateCelebrationPackage(token, payload);
        showToast('Nueva celebración creada y publicada en /celebraciones.');
      }
      setPkgModalOpen(false);
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error guardando celebración.');
    } finally {
      setSavingPkg(false);
    }
  }

  async function handleDeletePkg(pkg: CelebrationPackage) {
    const ok = window.confirm(`¿Eliminar "${pkg.label}" del catálogo de celebraciones?`);
    if (!ok) return;
    try {
      const res = await api.adminDeleteCelebrationPackage(token, pkg.id);
      showToast(res.message);
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  }

  // --- Celebration Requests CRUD ---
  async function handleCelebrationStatus(id: number, status: string) {
    await api.adminUpdateCelebration(token, id, { status });
    showToast('Estado de solicitud actualizado.');
    await loadAll(token);
  }

  async function handleSaveRequestEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingRequest) return;
    try {
      await api.adminUpdateCelebration(token, editingRequest.id, {
        eventTitle: editingRequest.eventTitle,
        preferredDate: editingRequest.preferredDate,
        preferredTime: editingRequest.preferredTime,
        guestsCount: Number(editingRequest.guestsCount),
        estimatedTotalArs: Number(editingRequest.estimatedTotalArs),
        status: editingRequest.status,
        adminNotes: editingRequest.adminNotes,
      });
      setEditingRequest(null);
      showToast('Solicitud de celebración actualizada.');
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Error al actualizar solicitud.');
    }
  }

  async function handleDeleteCelebrationRequest(req: CelebrationRequest) {
    const ok = window.confirm(`¿Eliminar la solicitud ${req.request_code} de ${req.contact_name}?`);
    if (!ok) return;
    try {
      const res = await api.adminDeleteCelebration(token, req.id);
      showToast(res.message);
      await loadAll(token);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo eliminar la solicitud.');
    }
  }

  function exportEnrollmentsCSV() {
    const header = [
      'Codigo',
      'Alumno',
      'Email',
      'Telefono',
      'Propuesta',
      'Fecha',
      'Cupos',
      'Metodo',
      'Total ARS',
      'Estado',
    ];
    const rows = enrollments.map((e) => [
      e.booking_code,
      `"${e.full_name}"`,
      e.email,
      `"${e.phone}"`,
      `"${e.course_title || ''}"`,
      e.session_date || '',
      e.seats,
      e.payment_method,
      e.total_ars,
      e.payment_status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inscripciones-lorien-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!token) {
    return (
      <div className="flex min-h-[75vh] items-center justify-center px-4 py-16 celadon-halo">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md rounded-3xl border border-[#D8E7E3] bg-white p-8 shadow-lg"
        >
          <div className="flex flex-col items-center text-center">
            <BrandLogo size="lg" showText={false} />
            <h1 className="mt-4 font-display text-3xl font-semibold text-[#1F2726]">
              Panel de Gestión Lörien
            </h1>
            <p className="mt-1 text-xs text-[#546B66]">
              Administración de talleres, seminarios, horno y celebraciones (CABA · ARS)
            </p>
          </div>

          <div className="mt-6">
            <label className="text-xs font-semibold uppercase tracking-[0.16em] text-[#546B66]">
              Clave de acceso del atelier
            </label>
            <div className="relative mt-2">
              <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7A77]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ingresá la clave"
                className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] py-3 pl-11 pr-4 text-sm focus:border-[#5B8C83] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {loginError && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#E5B8A5] bg-[#FDF3EE] px-3.5 py-2.5 text-xs text-[#8F3F20]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {loginError}
            </div>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="mt-6 w-full rounded-full bg-[#1F2726] py-3 text-sm font-semibold text-white transition hover:bg-[#324240] disabled:opacity-60"
          >
            {loggingIn ? 'Ingresando...' : 'Ingresar al Panel'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="pb-20">
      {/* Header */}
      <section className="border-b border-[#E6DFD5] bg-[#1F2726] py-10 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#C9E6E0]">
              Backoffice Completo · Atelier Lörien Cerámica
            </span>
            <h1 className="mt-1 font-display text-4xl font-medium">Panel de Administración</h1>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadAll(token)}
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
              Salir
            </button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        {toast && (
          <div className="mb-6 flex items-center gap-2 rounded-2xl border border-[#B7DCD4] bg-[#EBF6F3] px-5 py-3 text-sm font-medium text-[#28534B]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toast}
          </div>
        )}

        {/* KPI Cards */}
        {kpis && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-3xl border border-[#E6DFD5] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-[#546B66]">
                <span>Ingresos Proyectados (Talleres)</span>
                <TrendingUp className="h-4 w-4 text-[#5B8C83]" />
              </div>
              <div className="mt-2 font-display text-3xl font-bold text-[#1F2726]">
                {formatARS(kpis.projectedRevenueArs)}
              </div>
              <div className="mt-1 text-xs text-[#395D56]">
                Cobrado: {formatARS(kpis.collectedRevenueArs)}
              </div>
            </div>

            <div className="rounded-3xl border border-[#E6DFD5] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-[#546B66]">
                <span>Alumnos Inscriptos</span>
                <Users className="h-4 w-4 text-[#5B8C83]" />
              </div>
              <div className="mt-2 font-display text-3xl font-bold text-[#1F2726]">
                {kpis.activeSeats} cupos
              </div>
              <div className="mt-1 text-xs text-[#546B66]">
                {kpis.totalEnrollments} reservas registradas
              </div>
            </div>

            <div className="rounded-3xl border border-[#E6DFD5] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-[#546B66]">
                <span>Ocupación del Calendario</span>
                <Sparkles className="h-4 w-4 text-[#5B8C83]" />
              </div>
              <div className="mt-2 font-display text-3xl font-bold text-[#1F2726]">
                {kpis.occupancyPct}%
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EFECE6]">
                <div
                  className="h-full rounded-full bg-[#5B8C83]"
                  style={{ width: `${Math.min(100, kpis.occupancyPct)}%` }}
                />
              </div>
            </div>

            <div className="rounded-3xl border border-[#E6DFD5] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-[#546B66]">
                <span>Celebraciones Especiales</span>
                <PartyPopper className="h-4 w-4 text-[#BE7F61]" />
              </div>
              <div className="mt-2 font-display text-3xl font-bold text-[#1F2726]">
                {formatARS(kpis.celebrationsPipelineArs)}
              </div>
              <div className="mt-1 text-xs text-[#8C5338]">
                {kpis.pendingCelebrationRequests} nuevas · {kpis.confirmedCelebrationRequests}{' '}
                confirmadas
              </div>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex flex-wrap rounded-full bg-[#EFECE6] p-1">
            {[
              { id: 'talleres' as const, label: `Talleres, Seminarios y Horno (${courses.length})` },
              { id: 'celebraciones' as const, label: `Celebraciones (${celebrationPackages.length} / ${celebrations.length})` },
              { id: 'config_celebraciones' as const, label: 'Configuración Celebraciones' },
              { id: 'inscripciones' as const, label: `Inscripciones (${enrollments.length})` },
              { id: 'asistencias' as const, label: `Asistencias (${attendances.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                  tab === item.id
                    ? 'bg-[#1F2726] text-white'
                    : 'text-[#4A5755] hover:text-[#1F2726]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'inscripciones' && (
            <button
              type="button"
              onClick={exportEnrollmentsCSV}
              className="inline-flex items-center gap-2 rounded-full border border-[#DFDDD6] bg-white px-4 py-2 text-xs font-semibold text-[#1F2726] hover:bg-[#E2F2EE]"
            >
              <Download className="h-3.5 w-3.5 text-[#5B8C83]" />
              Exportar CSV
            </button>
          )}

          {tab === 'talleres' && (
            <button
              type="button"
              onClick={openNewCourseModal}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#324240]"
            >
              <Plus className="h-4 w-4 text-[#C9E6E0]" />
              Crear Taller / Seminario / Servicio
            </button>
          )}

          {tab === 'celebraciones' && (
            <button
              type="button"
              onClick={openNewPkgModal}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#324240]"
            >
              <Plus className="h-4 w-4 text-[#C9E6E0]" />
              Crear Nueva Celebración
            </button>
          )}
        </div>

        {/* TAB 1: TALLERES, SEMINARIOS Y HORNO */}
        {tab === 'talleres' && (
          <div className="mt-6 grid gap-5">
            {courses.map((course) => (
              <div
                key={course.id}
                className="rounded-3xl border border-[#E6DFD5] bg-white p-5 shadow-xs sm:p-6"
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex flex-col gap-4 sm:flex-row">
                    <div className="h-28 w-full shrink-0 overflow-hidden rounded-2xl border border-[#EFECE6] sm:w-40">
                      <img
                        src={course.image_url}
                        alt={course.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[#E2F2EE] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#28534B]">
                          {categoryLabel(course.category)}
                        </span>
                        <span className="text-xs text-[#546B66]">
                          {course.technique} · {course.level}
                        </span>
                        {!course.active && (
                          <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                            Oculto
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 font-display text-3xl font-semibold text-[#1F2726]">
                        {course.title}
                      </h3>
                      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#4A5755]">
                        {course.short_description}
                      </p>
                      <p className="mt-2 text-xs font-medium text-[#395D56]">
                        {formatARS(course.price_ars)} · {course.duration_label} · {course.instructor}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditCourseModal(course)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#B7DCD4] bg-[#F1F9F7] px-3.5 py-1.5 text-xs font-semibold text-[#1F2726] hover:bg-[#E2F2EE]"
                    >
                      <Pencil className="h-3.5 w-3.5 text-[#395D56]" />
                      Editar precio y detalles
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCourse(course, 'featured')}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                        course.featured
                          ? 'border-[#5B8C83] bg-[#E2F2EE] text-[#28534B]'
                          : 'border-[#DFDDD6] text-[#546B66]'
                      }`}
                    >
                      {course.featured ? '★ Destacado' : 'Destacar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCourse(course, 'active')}
                      className="rounded-full border border-[#DFDDD6] px-3.5 py-1.5 text-xs font-semibold text-[#4A5755]"
                    >
                      {course.active ? 'Ocultar' : 'Publicar'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSessionCourseId(sessionCourseId === course.id ? null : course.id)
                      }
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      <CalendarPlus className="h-3.5 w-3.5 text-[#C9E6E0]" />
                      Agregar Fecha
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCourse(course)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E5B8A5] bg-[#FDF3EE] px-3 py-1.5 text-xs font-semibold text-[#9A3E20] hover:bg-[#FAE6DC]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar
                    </button>
                  </div>
                </div>

                {/* Inline Add Session Form */}
                {sessionCourseId === course.id && (
                  <form
                    onSubmit={handleAddSession}
                    className="mt-4 grid gap-3 rounded-2xl border border-[#B7DCD4] bg-[#F1F9F7] p-4 sm:grid-cols-6"
                  >
                    <input
                      type="date"
                      required
                      value={newSession.sessionDate}
                      onChange={(e) =>
                        setNewSession({ ...newSession, sessionDate: e.target.value })
                      }
                      className="rounded-xl border border-[#D4E9E4] bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="time"
                      required
                      value={newSession.startTime}
                      onChange={(e) => setNewSession({ ...newSession, startTime: e.target.value })}
                      className="rounded-xl border border-[#D4E9E4] bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="time"
                      required
                      value={newSession.endTime}
                      onChange={(e) => setNewSession({ ...newSession, endTime: e.target.value })}
                      className="rounded-xl border border-[#D4E9E4] bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      max={40}
                      required
                      value={newSession.capacity}
                      onChange={(e) => setNewSession({ ...newSession, capacity: e.target.value })}
                      placeholder="Cupos"
                      className="rounded-xl border border-[#D4E9E4] bg-white px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      value={newSession.scheduleNote}
                      onChange={(e) =>
                        setNewSession({ ...newSession, scheduleNote: e.target.value })
                      }
                      placeholder="Nota del turno"
                      className="rounded-xl border border-[#D4E9E4] bg-white px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#1F2726] px-4 py-2 text-xs font-semibold text-white"
                    >
                      Publicar Fecha
                    </button>
                  </form>
                )}

                {/* Dates / Sessions List with Edit & Delete */}
                <div className="mt-4 border-t border-[#F0ECE4] pt-4">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#546B66]">
                    Fechas programadas ({course.sessions.length})
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {course.sessions.length === 0 ? (
                      <span className="text-xs text-[#6B7A77]">
                        Sin fechas cargadas. Usá &ldquo;Agregar Fecha&rdquo; para publicar turnos.
                      </span>
                    ) : (
                      course.sessions.map((s) => (
                        <div
                          key={s.id}
                          className="inline-flex items-center gap-2 rounded-xl border border-[#E6DFD5] bg-[#FAF8F4] px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold capitalize text-[#1F2726]">
                              {formatDateES(s.session_date)}
                            </span>{' '}
                            · {s.start_time}-{s.end_time} hs ·{' '}
                            <span className="font-semibold text-[#395D56]">
                              {s.booked_seats}/{s.capacity}
                            </span>
                            {s.schedule_note && (
                              <span className="ml-1 text-[11px] text-[#6B7A77]">
                                ({s.schedule_note})
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => openEditSessionModal(course.title, s)}
                            title="Editar fecha"
                            className="rounded-lg p-1 text-[#395D56] hover:bg-[#E2F2EE]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSession(s.id)}
                            title="Eliminar fecha"
                            className="rounded-lg p-1 text-[#9A3E20] hover:bg-[#FAE6DC]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 2: CELEBRACIONES (CATÁLOGO + SOLICITUDES) */}
        {tab === 'celebraciones' && (
          <div className="mt-6 space-y-10">
            {/* A: Catálogo editable de Celebraciones */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-3xl font-semibold text-[#1F2726]">
                    Catálogo de Celebraciones Especiales
                  </h2>
                  <p className="text-xs text-[#546B66]">
                    Creá, modificá fotos, descripciones, fechas y precios base ARS que ven los
                    clientes en /celebraciones.
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-5 md:grid-cols-2">
                {celebrationPackages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="flex flex-col justify-between overflow-hidden rounded-3xl border border-[#E6DFD5] bg-white shadow-xs"
                  >
                    <div className="flex flex-col sm:flex-row">
                      <div className="h-40 w-full shrink-0 overflow-hidden sm:h-auto sm:w-44">
                        <img
                          src={pkg.image_url}
                          alt={pkg.label}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex-1 p-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-full bg-[#E2F2EE] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#28534B]">
                            {pkg.active ? 'Visible en web' : 'Oculta'}
                          </span>
                          <span className="font-display text-2xl font-bold text-[#1F2726]">
                            {formatARS(pkg.base_price_per_person_ars)}
                            <span className="font-sans text-[11px] font-normal text-[#546B66]">
                              /pers.
                            </span>
                          </span>
                        </div>
                        <h3 className="mt-2 font-display text-2xl font-semibold text-[#1F2726]">
                          {pkg.label}
                        </h3>
                        <p className="mt-1 text-xs text-[#4A5755]">{pkg.tagline}</p>
                        <p className="mt-2 text-[11px] font-medium text-[#395D56]">
                          Fechas: {pkg.available_dates_note}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#F0ECE4] bg-[#FAF8F4] px-5 py-3">
                      <button
                        type="button"
                        onClick={() => openEditPkgModal(pkg)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#B7DCD4] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1F2726] hover:bg-[#E2F2EE]"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#395D56]" />
                        Editar foto, precio y textos
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePkg(pkg)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E5B8A5] bg-[#FDF3EE] px-3 py-1.5 text-xs font-semibold text-[#9A3E20] hover:bg-[#FAE6DC]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Eliminar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* B: Solicitudes de Clientes */}
            <div>
              <h2 className="font-display text-3xl font-semibold text-[#1F2726]">
                Solicitudes Recibidas de Celebraciones ({celebrations.length})
              </h2>
              <div className="mt-4 grid gap-5">
                {celebrations.map((req) => {
                  const badge = celebrationStatusMeta(req.status);
                  return (
                    <div
                      key={req.id}
                      className="rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono text-xs font-bold text-[#395D56]">
                              {req.request_code}
                            </span>
                            <span
                              className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <h3 className="mt-1 font-display text-3xl font-semibold text-[#1F2726]">
                            {req.event_title}{' '}
                            {req.company_or_group ? `· ${req.company_or_group}` : ''}
                          </h3>
                          <p className="mt-1 text-xs text-[#546B66]">
                            Fecha:{' '}
                            <strong className="capitalize">{formatDateES(req.preferred_date)}</strong>{' '}
                            a las {req.preferred_time} hs · {req.guests_count} invitados ·{' '}
                            {req.duration_hours} hs
                          </p>
                        </div>

                        <div className="text-left sm:text-right">
                          <div className="font-display text-3xl font-bold text-[#1F2726]">
                            {formatARS(req.estimated_total_ars)}
                          </div>
                          <div className="text-xs text-[#546B66]">
                            {formatARS(req.price_per_person_ars)} / persona
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 grid gap-4 rounded-2xl bg-[#FAF8F4] p-4 text-xs sm:grid-cols-2">
                        <div className="space-y-1">
                          <div className="font-semibold text-[#1F2726]">
                            Experiencia y adicionales
                          </div>
                          <p className="text-[#4A5755]">{req.experience_package}</p>
                          {req.addons.length > 0 && (
                            <p className="text-[#395D56]">+ {req.addons.join(' · ')}</p>
                          )}
                          {req.notes && (
                            <p className="italic text-[#6B7A77]">Nota cliente: “{req.notes}”</p>
                          )}
                        </div>
                        <div className="space-y-1">
                          <div className="font-semibold text-[#1F2726]">Datos de contacto</div>
                          <p className="text-[#4A5755]">{req.contact_name}</p>
                          <p className="text-[#4A5755]">
                            {req.contact_email} · {req.contact_phone}
                          </p>
                          {req.admin_notes && (
                            <p className="pt-1 font-medium text-[#395D56]">
                              Nota interna: {req.admin_notes}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {(['nueva', 'presupuestada', 'confirmada', 'rechazada'] as const).map(
                            (st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => handleCelebrationStatus(req.id, st)}
                                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                                  req.status === st
                                    ? 'bg-[#1F2726] text-white'
                                    : 'border border-[#DFDDD6] bg-white text-[#4A5755] hover:bg-[#F2EEE7]'
                                }`}
                              >
                                {st}
                              </button>
                            )
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingRequest({
                                id: req.id,
                                requestCode: req.request_code,
                                eventTitle: req.event_title,
                                preferredDate: req.preferred_date,
                                preferredTime: req.preferred_time,
                                guestsCount: String(req.guests_count),
                                estimatedTotalArs: String(req.estimated_total_ars),
                                status: req.status,
                                adminNotes: req.admin_notes || '',
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#B7DCD4] bg-[#F1F9F7] px-3.5 py-1.5 text-xs font-semibold text-[#1F2726]"
                          >
                            <Pencil className="h-3.5 w-3.5 text-[#395D56]" />
                            Editar fecha / precio
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCelebrationRequest(req)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E5B8A5] bg-[#FDF3EE] px-3 py-1.5 text-xs font-semibold text-[#9A3E20]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Eliminar
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB: CONFIGURACIÓN CELEBRACIONES (4 SECCIONES) */}
        {tab === 'config_celebraciones' && (
          <CelebrationConfigPanel token={token} onToast={showToast} />
        )}

        {/* TAB 3: INSCRIPCIONES */}
        {tab === 'inscripciones' && (
          <div className="mt-6 overflow-hidden rounded-3xl border border-[#E6DFD5] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#EFECE6] bg-[#FAF8F4] text-xs uppercase tracking-[0.12em] text-[#546B66]">
                  <tr>
                    <th className="px-5 py-3.5">Código / Alumno</th>
                    <th className="px-5 py-3.5">Propuesta y Fecha</th>
                    <th className="px-5 py-3.5">Cupos / Pago</th>
                    <th className="px-5 py-3.5">Total ARS</th>
                    <th className="px-5 py-3.5">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {enrollments.map((e) => {
                    const badge = paymentStatusMeta(e.payment_status);
                    return (
                      <tr key={e.id} className="hover:bg-[#FAF8F4]/70">
                        <td className="px-5 py-4">
                          <div className="font-mono text-xs font-bold text-[#395D56]">
                            {e.booking_code}
                          </div>
                          <div className="font-semibold text-[#1F2726]">{e.full_name}</div>
                          <div className="text-xs text-[#6B7A77]">
                            {e.email} · {e.phone}
                          </div>
                          {e.notes && (
                            <div className="mt-1 text-[11px] italic text-[#546B66]">
                              “{e.notes}”
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-medium text-[#1F2726]">{e.course_title}</div>
                          <div className="text-xs capitalize text-[#546B66]">
                            {e.session_date ? formatDateES(e.session_date) : ''} · {e.start_time} hs
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-medium text-[#1F2726]">
                            {e.seats} {e.seats === 1 ? 'cupo' : 'cupos'}
                          </div>
                          <div className="text-xs text-[#6B7A77]">
                            {paymentMethodLabel(e.payment_method)}
                          </div>
                        </td>
                        <td className="px-5 py-4 font-semibold text-[#1F2726]">
                          {formatARS(e.total_ars)}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <select
                              value={e.payment_status}
                              onChange={(ev) => handleEnrollmentStatus(e.id, ev.target.value)}
                              className={`rounded-full border px-3 py-1.5 text-xs font-semibold focus:outline-none ${badge.className}`}
                            >
                              <option value="pendiente">Pendiente</option>
                              <option value="senado">Señado (50%)</option>
                              <option value="pagado">Pagado</option>
                              <option value="cancelado">Cancelado</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => setDeletingEnrollment(e)}
                              title={`Eliminar inscripción de ${e.full_name}`}
                              aria-label={`Eliminar inscripción de ${e.full_name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600 transition hover:border-red-300 hover:bg-red-100 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: ASISTENCIAS */}
        {tab === 'asistencias' && (
          <div className="mt-6 overflow-hidden rounded-3xl border border-[#E6DFD5] bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#EFECE6] bg-[#FAF8F4] text-xs uppercase tracking-[0.12em] text-[#546B66]">
                  <tr>
                    <th className="px-5 py-3.5">Alumna / Reserva</th>
                    <th className="px-5 py-3.5">Taller / Seminario</th>
                    <th className="px-5 py-3.5">Turno Elegido</th>
                    <th className="px-5 py-3.5">Estado Asistencia</th>
                    <th className="px-5 py-3.5">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0ECE4]">
                  {attendances.map((a) => {
                    const badge = attendanceStatusMeta(a.status);
                    return (
                      <tr key={a.id} className="hover:bg-[#FAF8F4]/70">
                        <td className="px-5 py-4">
                          <div className="font-semibold text-[#1F2726]">{a.student_name}</div>
                          <div className="text-xs text-[#6B7A77]">
                            {a.student_email} · <span className="font-mono">{a.booking_code}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-medium text-[#1F2726]">{a.course_title}</div>
                          <div className="text-xs text-[#546B66]">
                            {a.course_category === 'taller'
                              ? `Clase ${a.class_number} de 4`
                              : categoryLabel(a.course_category)}
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-medium capitalize text-[#1F2726]">
                            {formatDateES(a.scheduled_date)}
                          </div>
                          <div className="text-xs text-[#546B66]">
                            {a.start_time} a {a.end_time} hs
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`inline-block rounded-full border px-3 py-1 text-xs font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-xs text-[#546B66]">
                          {a.notes ||
                            (a.confirmed_at ? 'Confirmada por la alumna' : 'Aguardando confirmación')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: CREATE / EDIT COURSE (TALLER / SEMINARIO / SERVICIO) */}
      {courseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveCourse}
            className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-2xl sm:p-8 space-y-5"
          >
            <button
              type="button"
              onClick={() => setCourseModalOpen(false)}
              className="absolute right-4 top-4 rounded-full p-2 text-[#546B66] hover:bg-[#F2EEE7]"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#5B8C83]">
                {courseForm.id ? 'Modificar Propuesta' : 'Nueva Propuesta'}
              </span>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#1F2726]">
                {courseForm.id ? courseForm.title : 'Crear Taller, Seminario o Servicio'}
              </h2>
            </div>

            <ImagePickerField
              token={token}
              value={courseForm.imageUrl}
              onChange={(url) => setCourseForm({ ...courseForm, imageUrl: url })}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#546B66]">Título *</label>
                <input
                  required
                  value={courseForm.title}
                  onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#546B66]">Tipo *</label>
                <select
                  value={courseForm.category}
                  onChange={(e) =>
                    setCourseForm({ ...courseForm, category: e.target.value as CourseCategory })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                >
                  <option value="taller">Taller Regular</option>
                  <option value="seminario">Seminario Intensivo</option>
                  <option value="servicio">Servicio / Alquiler de Horno</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#546B66]">Precio (ARS) *</label>
                <input
                  required
                  type="number"
                  min={0}
                  step="1"
                  value={courseForm.priceArs}
                  onChange={(e) => setCourseForm({ ...courseForm, priceArs: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#546B66]">Técnica</label>
                <input
                  value={courseForm.technique}
                  onChange={(e) => setCourseForm({ ...courseForm, technique: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#546B66]">Nivel</label>
                <select
                  value={courseForm.level}
                  onChange={(e) => setCourseForm({ ...courseForm, level: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                >
                  <option value="Todos los niveles">Todos los niveles</option>
                  <option value="Inicial">Inicial</option>
                  <option value="Intermedio">Intermedio</option>
                  <option value="Avanzado">Avanzado</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#546B66]">Duración / Modalidad *</label>
                <input
                  required
                  value={courseForm.durationLabel}
                  onChange={(e) => setCourseForm({ ...courseForm, durationLabel: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#546B66]">Docente / Responsable</label>
                <input
                  value={courseForm.instructor}
                  onChange={(e) => setCourseForm({ ...courseForm, instructor: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#546B66]">
                  Descripción corta (se ve en tarjetas) *
                </label>
                <textarea
                  required
                  rows={2}
                  value={courseForm.shortDescription}
                  onChange={(e) =>
                    setCourseForm({ ...courseForm, shortDescription: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#546B66]">
                  Descripción completa (se ve en Programa y detalles)
                </label>
                <textarea
                  rows={3}
                  value={courseForm.description}
                  onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#546B66]">
                  Qué incluye (un ítem por línea)
                </label>
                <textarea
                  rows={3}
                  value={courseForm.includesText}
                  onChange={(e) => setCourseForm({ ...courseForm, includesText: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCourseModalOpen(false)}
                className="rounded-full border border-[#DFDDD6] px-5 py-2.5 text-xs font-semibold text-[#4A5755]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingCourse}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#324240] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5 text-[#C9E6E0]" />
                {savingCourse ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: EDIT SESSION DATE/TIME/CAPACITY */}
      {editingSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveSessionEdit}
            className="relative w-full max-w-md rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setEditingSession(null)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-[#546B66] hover:bg-[#F2EEE7]"
            >
              <X className="h-5 w-5" />
            </button>
            <div>
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#5B8C83]">
                Modificar Fecha / Turno
              </span>
              <h3 className="mt-1 font-display text-2xl font-semibold text-[#1F2726]">
                {editingSession.courseTitle}
              </h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#546B66]">Fecha *</label>
                <input
                  type="date"
                  required
                  value={editingSession.sessionDate}
                  onChange={(e) =>
                    setEditingSession({ ...editingSession, sessionDate: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Hora inicio *</label>
                <input
                  type="time"
                  required
                  value={editingSession.startTime}
                  onChange={(e) =>
                    setEditingSession({ ...editingSession, startTime: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Hora fin *</label>
                <input
                  type="time"
                  required
                  value={editingSession.endTime}
                  onChange={(e) =>
                    setEditingSession({ ...editingSession, endTime: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Cupos totales *</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={editingSession.capacity}
                  onChange={(e) =>
                    setEditingSession({ ...editingSession, capacity: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Nota del turno</label>
                <input
                  type="text"
                  value={editingSession.scheduleNote}
                  onChange={(e) =>
                    setEditingSession({ ...editingSession, scheduleNote: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="rounded-full border border-[#DFDDD6] px-4 py-2 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#1F2726] px-5 py-2 text-xs font-semibold text-white"
              >
                Guardar Fecha
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: CREATE / EDIT CELEBRATION PACKAGE */}
      {pkgModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSavePkg}
            className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-2xl sm:p-8 space-y-5"
          >
            <button
              type="button"
              onClick={() => setPkgModalOpen(false)}
              className="absolute right-4 top-4 rounded-full p-2 text-[#546B66] hover:bg-[#F2EEE7]"
            >
              <X className="h-5 w-5" />
            </button>

            <div>
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#5B8C83]">
                {pkgForm.id ? 'Modificar Celebración' : 'Nueva Celebración Especial'}
              </span>
              <h2 className="mt-1 font-display text-3xl font-semibold text-[#1F2726]">
                {pkgForm.id ? pkgForm.label : 'Crear Propuesta de Celebración'}
              </h2>
            </div>

            <ImagePickerField
              token={token}
              value={pkgForm.imageUrl}
              onChange={(url) => setPkgForm({ ...pkgForm, imageUrl: url })}
              label="Foto de la celebración"
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Nombre *</label>
                <input
                  required
                  value={pkgForm.label}
                  onChange={(e) => setPkgForm({ ...pkgForm, label: e.target.value })}
                  placeholder="Ej. Cumpleaños Creativo"
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">
                  Precio base por persona (ARS) *
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  step="1"
                  value={pkgForm.basePricePerPersonArs}
                  onChange={(e) =>
                    setPkgForm({ ...pkgForm, basePricePerPersonArs: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#546B66]">
                  Fechas y horarios disponibles
                </label>
                <input
                  value={pkgForm.availableDatesNote}
                  onChange={(e) => setPkgForm({ ...pkgForm, availableDatesNote: e.target.value })}
                  placeholder="Ej. Viernes, Sábados y Domingos · 16:00 a 21:00 hs"
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#546B66]">
                  Descripción corta (tarjeta) *
                </label>
                <textarea
                  required
                  rows={2}
                  value={pkgForm.tagline}
                  onChange={(e) => setPkgForm({ ...pkgForm, tagline: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#546B66]">
                  Descripción ampliada
                </label>
                <textarea
                  rows={3}
                  value={pkgForm.description}
                  onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1F2726]">
                <input
                  type="checkbox"
                  checked={pkgForm.active}
                  onChange={(e) => setPkgForm({ ...pkgForm, active: e.target.checked })}
                  className="h-4 w-4 accent-[#5B8C83]"
                />
                Visible públicamente en /celebraciones
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPkgModalOpen(false)}
                  className="rounded-full border border-[#DFDDD6] px-5 py-2.5 text-xs font-semibold text-[#4A5755]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPkg}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2726] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#324240] disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5 text-[#C9E6E0]" />
                  {savingPkg ? 'Guardando...' : 'Guardar Celebración'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: EDIT CELEBRATION REQUEST */}
      {editingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveRequestEdit}
            className="relative w-full max-w-md rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setEditingRequest(null)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-[#546B66] hover:bg-[#F2EEE7]"
            >
              <X className="h-5 w-5" />
            </button>
            <div>
              <span className="font-mono text-xs font-bold text-[#5B8C83]">
                {editingRequest.requestCode}
              </span>
              <h3 className="mt-1 font-display text-2xl font-semibold text-[#1F2726]">
                Modificar Solicitud de Celebración
              </h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#546B66]">Título del evento</label>
                <input
                  required
                  value={editingRequest.eventTitle}
                  onChange={(e) =>
                    setEditingRequest({ ...editingRequest, eventTitle: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Fecha *</label>
                <input
                  type="date"
                  required
                  value={editingRequest.preferredDate}
                  onChange={(e) =>
                    setEditingRequest({ ...editingRequest, preferredDate: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Horario</label>
                <input
                  type="time"
                  value={editingRequest.preferredTime}
                  onChange={(e) =>
                    setEditingRequest({ ...editingRequest, preferredTime: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Invitados</label>
                <input
                  type="number"
                  min={1}
                  value={editingRequest.guestsCount}
                  onChange={(e) =>
                    setEditingRequest({ ...editingRequest, guestsCount: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#546B66]">Total ARS</label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={editingRequest.estimatedTotalArs}
                  onChange={(e) =>
                    setEditingRequest({ ...editingRequest, estimatedTotalArs: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold text-[#546B66]">Notas internas del taller</label>
                <textarea
                  rows={2}
                  value={editingRequest.adminNotes}
                  onChange={(e) =>
                    setEditingRequest({ ...editingRequest, adminNotes: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-[#E6DFD5] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRequest(null)}
                className="rounded-full border border-[#DFDDD6] px-4 py-2 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#1F2726] px-5 py-2 text-xs font-semibold text-white"
              >
                Guardar Cambios
              </button>
            </div>
          </form>
        </div>
      )}
      {/* MODAL: CONFIRM DELETE ENROLLMENT */}
      {deletingEnrollment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2726]/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md rounded-3xl border border-[#E6DFD5] bg-white p-6 shadow-2xl space-y-4">
            <button
              type="button"
              onClick={() => !deletingEnrollmentBusy && setDeletingEnrollment(null)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-[#546B66] hover:bg-[#F2EEE7]"
              aria-label="Cerrar"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <Trash2 className="h-6 w-6" />
            </div>

            <div>
              <h3 className="font-display text-2xl font-semibold text-[#1F2726]">
                Eliminar inscripción
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4A5755]">
                ¿Estás segura de eliminar a{' '}
                <strong className="text-[#1F2726]">{deletingEnrollment.full_name}</strong>? Esta
                acción no se puede deshacer
              </p>
              <p className="mt-2 text-xs text-[#6B7A77]">
                Reserva <span className="font-mono font-semibold">{deletingEnrollment.booking_code}</span> ·{' '}
                {deletingEnrollment.course_title}
              </p>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingEnrollmentBusy}
                onClick={() => setDeletingEnrollment(null)}
                className="rounded-full border border-[#DFDDD6] bg-white px-5 py-2.5 text-xs font-semibold text-[#4A5755] hover:bg-[#F2EEE7] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingEnrollmentBusy}
                onClick={confirmDeleteEnrollment}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingEnrollmentBusy ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
