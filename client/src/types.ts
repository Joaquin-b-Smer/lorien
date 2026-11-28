export type CourseCategory = 'taller' | 'seminario' | 'servicio';

export interface Session {
  id: number;
  course_id: number;
  session_date: string;
  start_time: string;
  end_time: string;
  schedule_note: string;
  capacity: number;
  booked_seats: number;
  available_seats: number;
  location: string;
  status: 'open' | 'full' | 'cancelled';
}

export interface CalendarSession extends Session {
  course_slug: string;
  course_title: string;
  course_category: CourseCategory;
  course_technique: string;
  course_level: string;
  course_price_ars: number;
  course_duration_label: string;
  course_instructor: string;
  course_image_url: string;
}

export interface Course {
  id: number;
  slug: string;
  title: string;
  category: CourseCategory;
  technique: string;
  level: string;
  short_description: string;
  description: string;
  price_ars: number;
  duration_label: string;
  instructor: string;
  instructor_role: string;
  image_url: string;
  includes: string[];
  featured: boolean;
  active: boolean;
  sessions: Session[];
  total_available_seats: number;
  next_session: Session | null;
}

export interface Enrollment {
  id: number;
  booking_code: string;
  session_id: number;
  course_id: number;
  full_name: string;
  email: string;
  phone: string;
  seats: number;
  experience_level: string;
  payment_method: 'transferencia' | 'mercadopago' | 'sena_atelier';
  discount_ars: number;
  total_ars: number;
  amount_due_now_ars: number;
  payment_status: 'pendiente' | 'senado' | 'pagado' | 'cancelado';
  notes: string;
  created_at: string;
  session_date?: string;
  start_time?: string;
  end_time?: string;
  location?: string;
  schedule_note?: string;
  course_title?: string;
  course_category?: CourseCategory;
  duration_label?: string;
  image_url?: string;
}

export interface CelebrationPackage {
  id: number;
  slug: string;
  label: string;
  tagline: string;
  description: string;
  base_price_per_person_ars: number;
  image_url: string;
  available_dates_note: string;
  active: boolean;
  sort_order: number;
  created_at: string;
}

export interface CelebrationDurationConfig {
  id: number;
  name: string;
  hours: number;
  shortDescription: string;
  label: string;
  priceAdjustmentArs: number;
  active: boolean;
  sortOrder: number;
}

export interface CelebrationExperienceConfig {
  dbId: number;
  id: string;
  title: string;
  label: string;
  description: string;
  included: boolean;
  extraPerPersonArs: number;
  rawPricePerPersonArs?: number;
  active: boolean;
  sortOrder: number;
}

export interface CelebrationAddonConfig {
  dbId: number;
  id: string;
  title: string;
  label: string;
  description: string;
  type: 'per_person' | 'flat';
  priceArs: number;
  active: boolean;
  sortOrder: number;
}

export interface CelebrationPricing {
  currency: string;
  minGuests: number;
  maxGuests: number;
  defaultGuests: number;
  eventTypes: Array<{
    dbId?: number;
    id: string;
    label: string;
    tagline: string;
    description?: string;
    basePerPersonArs: number;
    imageUrl?: string;
    availableDatesNote?: string;
  }>;
  durations: CelebrationDurationConfig[];
  experiences: CelebrationExperienceConfig[];
  addons: CelebrationAddonConfig[];
}

export interface CelebrationRequest {
  id: number;
  request_code: string;
  event_type: string;
  event_title: string;
  preferred_date: string;
  preferred_time: string;
  guests_count: number;
  duration_hours: number;
  experience_package: string;
  addons: string[];
  estimated_total_ars: number;
  price_per_person_ars: number;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  company_or_group: string;
  notes: string;
  status: 'nueva' | 'presupuestada' | 'confirmada' | 'rechazada';
  admin_notes: string;
  created_at: string;
}

export interface OverviewResponse {
  studio: {
    name: string;
    location: string;
    neighborhood: string;
    currency: string;
  };
  stats: {
    activeTalleres: number;
    activeSeminarios: number;
    activeServicios?: number;
    upcomingSessions: number;
    openSeats: number;
  };
  featuredCourses: Course[];
}

export interface AdminKpis {
  totalEnrollments: number;
  activeSeats: number;
  projectedRevenueArs: number;
  collectedRevenueArs: number;
  occupancyPct: number;
  totalCelebrationRequests: number;
  pendingCelebrationRequests: number;
  confirmedCelebrationRequests: number;
  celebrationsPipelineArs: number;
}

export type AttendanceStatus =
  | 'pendiente'
  | 'confirmada'
  | 'cancelada_reprogramable'
  | 'reprogramada'
  | 'perdida';

export interface StudentProfile {
  email: string;
  fullName: string;
  phone: string;
}

export interface ClassAttendance {
  id: number;
  enrollment_id: number;
  student_email: string;
  course_id: number;
  session_id: number;
  class_number: number;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  status: AttendanceStatus;
  confirmed_at: string | null;
  cancelled_at: string | null;
  rescheduled_from_id: number | null;
  notes: string;
  course_title: string;
  course_category: CourseCategory;
  technique?: string;
  instructor?: string;
  booking_code: string;
  location?: string;
  student_name?: string;
  student_phone?: string;
  hours_until_class: number;
  can_confirm: boolean;
  can_cancel_with_reschedule: boolean;
  will_forfeit_if_cancelled: boolean;
  can_reschedule: boolean;
}

export interface RescheduleOption {
  id: number;
  course_id: number;
  session_date: string;
  start_time: string;
  end_time: string;
  schedule_note: string;
  capacity: number;
  booked_seats: number;
  available_seats: number;
  course_title: string;
  course_category: CourseCategory;
  technique: string;
  instructor: string;
  same_course: boolean;
}

export interface StudentPortalResponse {
  student: StudentProfile;
  policy: {
    cancelWindowHours: number;
    description: string;
  };
  enrollments: Enrollment[];
  attendances: ClassAttendance[];
}
