import type {
  AdminKpis,
  CalendarSession,
  CelebrationPackage,
  CelebrationPricing,
  CelebrationRequest,
  ClassAttendance,
  Course,
  Enrollment,
  OverviewResponse,
  RescheduleOption,
  StudentPortalResponse,
  StudentProfile,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

function buildApiUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_BASE}${url}`;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const { headers: customHeaders, ...restOptions } = options;
  const res = await fetch(buildApiUrl(url), {
    cache: 'no-store',
    ...restOptions,
    headers: {
      'Content-Type': 'application/json',
      ...(customHeaders || {}),
    },
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!res.ok) {
      throw new Error('Ocurrió un error al comunicarse con el servidor.');
    }
    throw new Error('El servidor no devolvió una respuesta JSON válida.');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    throw new Error(data?.error || 'Ocurrió un error al comunicarse con el servidor.');
  }
  return data as T;
}

export const api = {
  getOverview: () => request<OverviewResponse>('/api/overview'),

  getCourses: (params?: { category?: string; level?: string; technique?: string; search?: string }) => {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.level) query.set('level', params.level);
    if (params?.technique) query.set('technique', params.technique);
    if (params?.search) query.set('search', params.search);
    const qs = query.toString();
    return request<{ courses: Course[] }>(`/api/courses${qs ? `?${qs}` : ''}`);
  },

  getCalendar: (month: string, category = 'todos') =>
    request<{ sessions: CalendarSession[] }>(
      `/api/calendar?month=${encodeURIComponent(month)}&category=${encodeURIComponent(category)}`
    ),

  createEnrollment: (payload: {
    sessionId: number;
    fullName: string;
    email: string;
    phone: string;
    seats: number;
    experienceLevel: string;
    paymentMethod: 'transferencia' | 'mercadopago' | 'sena_atelier';
    notes: string;
  }) =>
    request<{ message: string; enrollment: Enrollment }>('/api/enrollments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  lookupEnrollments: (query: string) =>
    request<{ enrollments: Enrollment[] }>(`/api/enrollments/lookup?query=${encodeURIComponent(query)}`),

  cancelEnrollment: (bookingCode: string) =>
    request<{ message: string }>(`/api/enrollments/${encodeURIComponent(bookingCode)}/cancel`, {
      method: 'POST',
    }),

  getCelebrationPricing: () => request<CelebrationPricing>('/api/celebrations/pricing'),

  createCelebrationRequest: (payload: {
    eventTypeId: string;
    preferredDate: string;
    preferredTime: string;
    guestsCount: number;
    durationId?: number;
    durationHours: number;
    experienceId: string;
    addonIds: string[];
    contactName: string;
    contactEmail: string;
    contactPhone: string;
    companyOrGroup: string;
    notes: string;
  }) =>
    request<{ message: string; request: CelebrationRequest }>('/api/celebrations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  subscribeNewsletter: (email: string) =>
    request<{ message: string }>('/api/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  // Admin
  adminLogin: (password: string) =>
    request<{ token: string; studio: string }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  adminDashboard: (token: string) =>
    request<{ kpis: AdminKpis }>('/api/admin/dashboard', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminUploadImage: (token: string, dataUrl: string) =>
    request<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dataUrl }),
    }),

  adminCourses: (token: string) =>
    request<{ courses: Course[] }>('/api/admin/courses', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminCreateCourse: (token: string, payload: Record<string, unknown>) =>
    request<{ course: Course }>('/api/admin/courses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminUpdateCourse: (token: string, id: number, payload: Record<string, unknown>) =>
    request<{ course: Course }>(`/api/admin/courses/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminDeleteCourse: (token: string, id: number) =>
    request<{ message: string }>(`/api/admin/courses/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminAddSession: (
    token: string,
    courseId: number,
    payload: { sessionDate: string; startTime: string; endTime: string; scheduleNote: string; capacity: number }
  ) =>
    request<{ session: unknown }>(`/api/admin/courses/${courseId}/sessions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminUpdateSession: (
    token: string,
    sessionId: number,
    payload: { sessionDate?: string; startTime?: string; endTime?: string; scheduleNote?: string; capacity?: number; status?: string }
  ) =>
    request<{ session: unknown }>(`/api/admin/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminDeleteSession: (token: string, sessionId: number) =>
    request<{ message: string }>(`/api/admin/sessions/${sessionId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminEnrollments: (token: string) =>
    request<{ enrollments: Enrollment[] }>('/api/admin/enrollments', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminUpdateEnrollment: (token: string, id: number, paymentStatus: string) =>
    request<{ enrollment: Enrollment }>(`/api/admin/enrollments/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ paymentStatus }),
    }),

  adminDeleteEnrollment: (token: string, id: number) =>
    request<{ message: string }>(`/api/admin/enrollments/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminCelebrationPackages: (token: string) =>
    request<{ packages: CelebrationPackage[] }>('/api/admin/celebration-packages', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminCreateCelebrationPackage: (token: string, payload: Record<string, unknown>) =>
    request<{ package: CelebrationPackage }>('/api/admin/celebration-packages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminUpdateCelebrationPackage: (token: string, id: number, payload: Record<string, unknown>) =>
    request<{ package: CelebrationPackage }>(`/api/admin/celebration-packages/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminDeleteCelebrationPackage: (token: string, id: number) =>
    request<{ message: string }>(`/api/admin/celebration-packages/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminCelebrations: (token: string) =>
    request<{ requests: CelebrationRequest[] }>('/api/admin/celebrations', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminUpdateCelebration: (token: string, id: number, payload: Record<string, unknown>) =>
    request<{ request: CelebrationRequest }>(`/api/admin/celebrations/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminDeleteCelebration: (token: string, id: number) =>
    request<{ message: string }>(`/api/admin/celebrations/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }),

  // Admin Celebration Configurator (4 sections)
  adminCelebrationConfig: (token: string) =>
    request<CelebrationPricing>('/api/admin/celebration-config', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  adminUpdateGuestSettings: (
    token: string,
    payload: { minGuests: number; maxGuests: number; defaultGuests: number }
  ) =>
    request<{ message: string; minGuests: number; maxGuests: number; defaultGuests: number }>(
      '/api/admin/celebration-config/guests',
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      }
    ),

  adminCreateDuration: (token: string, payload: Record<string, unknown>) =>
    request<{ id: number; config: CelebrationPricing }>('/api/admin/celebration-config/durations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminUpdateDuration: (token: string, id: number, payload: Record<string, unknown>) =>
    request<{ config: CelebrationPricing }>(`/api/admin/celebration-config/durations/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminDeleteDuration: (token: string, id: number) =>
    request<{ message: string; config: CelebrationPricing }>(
      `/api/admin/celebration-config/durations/${id}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  adminCreateExperience: (token: string, payload: Record<string, unknown>) =>
    request<{ id: number; config: CelebrationPricing }>(
      '/api/admin/celebration-config/experiences',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      }
    ),

  adminUpdateExperience: (token: string, id: number, payload: Record<string, unknown>) =>
    request<{ config: CelebrationPricing }>(`/api/admin/celebration-config/experiences/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminReorderExperiences: (token: string, orderedIds: number[]) =>
    request<{ config: CelebrationPricing }>('/api/admin/celebration-config/experiences/reorder', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderedIds }),
    }),

  adminDeleteExperience: (token: string, id: number) =>
    request<{ message: string; config: CelebrationPricing }>(
      `/api/admin/celebration-config/experiences/${id}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  adminCreateAddon: (token: string, payload: Record<string, unknown>) =>
    request<{ id: number; config: CelebrationPricing }>('/api/admin/celebration-config/addons', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminUpdateAddon: (token: string, id: number, payload: Record<string, unknown>) =>
    request<{ config: CelebrationPricing }>(`/api/admin/celebration-config/addons/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    }),

  adminDeleteAddon: (token: string, id: number) =>
    request<{ message: string; config: CelebrationPricing }>(
      `/api/admin/celebration-config/addons/${id}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  adminAttendances: (token: string) =>
    request<{ attendances: ClassAttendance[] }>('/api/admin/attendances', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  // Student Portal (Paid Students)
  studentRegister: (payload: { email: string; bookingCode: string; password: string }) =>
    request<{ message: string; token: string; student: StudentProfile }>('/api/student/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  studentLogin: (payload: { email: string; password: string }) =>
    request<{ token: string; student: StudentProfile }>('/api/student/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  studentMe: (token: string) =>
    request<StudentPortalResponse>('/api/student/me', {
      headers: { Authorization: `Bearer ${token}` },
    }),

  studentConfirmAttendance: (token: string, attendanceId: number) =>
    request<{ message: string; attendance: ClassAttendance }>(
      `/api/student/attendances/${attendanceId}/confirm`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  studentCancelAttendance: (token: string, attendanceId: number) =>
    request<{ outcome: 'reprogramable' | 'perdida'; message: string; attendance: ClassAttendance }>(
      `/api/student/attendances/${attendanceId}/cancel`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  studentRescheduleOptions: (token: string, attendanceId: number) =>
    request<{ options: RescheduleOption[] }>(
      `/api/student/attendances/${attendanceId}/reschedule-options`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    ),

  studentReschedule: (token: string, attendanceId: number, targetSessionId: number) =>
    request<{ message: string; attendance: ClassAttendance }>(
      `/api/student/attendances/${attendanceId}/reschedule`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ targetSessionId }),
      }
    ),
};
