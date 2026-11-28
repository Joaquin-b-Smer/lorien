import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db, ensureAttendancesForPaidEnrollment, initDatabase } from './db.js';
import { calculateCelebrationQuote } from './pricing.js';
import { validateCelebrationDateTime } from './celebrationSchedule.js';
import {
  computeHoursUntilClass,
  hashPassword,
  signToken,
  verifyPassword,
  verifyToken,
} from './auth.js';

initDatabase();

const app = express();
const PORT = Number(process.env.PORT || 4000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'lorien2026';
const CANCEL_WINDOW_HOURS = 3;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  next();
});
app.use('/uploads', express.static(uploadsDir));

function getActiveCelebrationEventTypes() {
  return db
    .prepare('SELECT * FROM celebration_packages WHERE active = 1 ORDER BY sort_order ASC, id ASC')
    .all()
    .map((p) => ({
      dbId: p.id,
      id: p.slug,
      label: p.label,
      tagline: p.tagline,
      description: p.description,
      basePerPersonArs: p.base_price_per_person_ars,
      imageUrl: p.image_url,
      availableDatesNote: p.available_dates_note,
      active: Boolean(p.active),
    }));
}

function getCelebrationConfigFromDb(onlyActive = true) {
  const guestRow = db.prepare('SELECT * FROM celebration_guest_settings WHERE id = 1').get() || {
    min_guests: 6,
    max_guests: 30,
    default_guests: 12,
  };

  const whereActive = onlyActive ? 'WHERE active = 1' : '';

  const durations = db
    .prepare(`SELECT * FROM celebration_durations ${whereActive} ORDER BY sort_order ASC, id ASC`)
    .all()
    .map((d) => ({
      id: d.id,
      name: d.name,
      hours: d.hours,
      shortDescription: d.short_description,
      label: d.short_description ? `${d.name} · ${d.short_description}` : d.name,
      priceAdjustmentArs: d.price_adjustment_ars,
      active: Boolean(d.active),
      sortOrder: d.sort_order,
    }));

  const experiences = db
    .prepare(`SELECT * FROM celebration_experiences ${whereActive} ORDER BY sort_order ASC, id ASC`)
    .all()
    .map((ex) => ({
      dbId: ex.id,
      id: ex.slug,
      title: ex.title,
      label: ex.title,
      description: ex.description,
      included: Boolean(ex.included),
      extraPerPersonArs: ex.included ? 0 : ex.extra_price_per_person_ars,
      rawPricePerPersonArs: ex.extra_price_per_person_ars,
      active: Boolean(ex.active),
      sortOrder: ex.sort_order,
    }));

  const addons = db
    .prepare(`SELECT * FROM celebration_addons ${whereActive} ORDER BY sort_order ASC, id ASC`)
    .all()
    .map((a) => ({
      dbId: a.id,
      id: a.slug,
      title: a.title,
      label: a.title,
      description: a.description,
      type: a.pricing_type,
      priceArs: a.price_ars,
      active: Boolean(a.active),
      sortOrder: a.sort_order,
    }));

  return {
    currency: 'ARS',
    minGuests: guestRow.min_guests,
    maxGuests: guestRow.max_guests,
    defaultGuests: guestRow.default_guests,
    eventTypes: getActiveCelebrationEventTypes(),
    durations,
    experiences,
    addons,
  };
}

function hydrateCelebrationPackage(p) {
  return {
    id: p.id,
    slug: p.slug,
    label: p.label,
    tagline: p.tagline,
    description: p.description,
    base_price_per_person_ars: p.base_price_per_person_ars,
    image_url: p.image_url,
    available_dates_note: p.available_dates_note,
    active: Boolean(p.active),
    sort_order: p.sort_order,
    created_at: p.created_at,
  };
}

function generateCode(prefix) {
  const year = new Date().getFullYear();
  const rand = crypto.randomInt(1000, 9999);
  return `${prefix}-${year}-${rand}`;
}

function hydrateCourse(courseRow) {
  const sessions = db
    .prepare(
      `SELECT * FROM sessions
       WHERE course_id = ? AND status != 'cancelled'
       ORDER BY session_date ASC, start_time ASC`
    )
    .all(courseRow.id)
    .map((s) => ({
      ...s,
      available_seats: Math.max(0, s.capacity - s.booked_seats),
    }));

  return {
    ...courseRow,
    featured: Boolean(courseRow.featured),
    active: Boolean(courseRow.active),
    includes: JSON.parse(courseRow.includes_json || '[]'),
    sessions,
    total_available_seats: sessions.reduce((acc, s) => acc + s.available_seats, 0),
    next_session: sessions[0] || null,
  };
}

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'admin') {
    return res.status(401).json({ error: 'Sesión de administración inválida o expirada. Volvé a ingresar con tu clave.' });
  }
  next();
}

function requireStudent(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'student' || !payload.email) {
    return res.status(401).json({ error: 'Tu sesión expiró. Ingresá nuevamente con tu usuario y contraseña.' });
  }
  req.student = { email: payload.email, fullName: payload.fullName, phone: payload.phone || '' };
  next();
}

function syncStudentAttendancesForEmail(email) {
  const paidEnrollments = db
    .prepare("SELECT id FROM enrollments WHERE LOWER(email) = LOWER(?) AND payment_status = 'pagado'")
    .all(email);
  for (const enr of paidEnrollments) {
    ensureAttendancesForPaidEnrollment(enr.id);
  }

  // Auto-mark overdue unconfirmed classes as perdida once start time passes
  const pendingRows = db
    .prepare(
      `SELECT id, scheduled_date, start_time FROM class_attendances
       WHERE LOWER(student_email) = LOWER(?) AND status = 'pendiente'`
    )
    .all(email);

  const nowMs = Date.now();
  const markLost = db.prepare(
    "UPDATE class_attendances SET status = 'perdida', notes = 'Clase vencida sin confirmación previa' WHERE id = ?"
  );
  for (const row of pendingRows) {
    if (computeHoursUntilClass(row.scheduled_date, row.start_time, nowMs) <= 0) {
      markLost.run(row.id);
    }
  }
}

function decorateAttendance(row, nowMs = Date.now()) {
  const hoursUntil = computeHoursUntilClass(row.scheduled_date, row.start_time, nowMs);
  const activeUpcoming = (row.status === 'pendiente' || row.status === 'confirmada') && hoursUntil > 0;
  return {
    ...row,
    hours_until_class: Number(hoursUntil.toFixed(2)),
    can_confirm: row.status === 'pendiente' && hoursUntil > 0,
    can_cancel_with_reschedule: activeUpcoming && hoursUntil >= CANCEL_WINDOW_HOURS,
    will_forfeit_if_cancelled: activeUpcoming && hoursUntil < CANCEL_WINDOW_HOURS,
    can_reschedule: row.status === 'cancelada_reprogramable',
  };
}

// --- Public API ---

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', studio: 'Lörien Cerámica', location: 'Capital Federal, Buenos Aires', currency: 'ARS' });
});

app.get('/api/overview', (_req, res) => {
  const courseStats = db
    .prepare(
      `SELECT
        SUM(CASE WHEN category = 'taller' AND active = 1 THEN 1 ELSE 0 END) as active_talleres,
        SUM(CASE WHEN category = 'seminario' AND active = 1 THEN 1 ELSE 0 END) as active_seminarios,
        SUM(CASE WHEN category = 'servicio' AND active = 1 THEN 1 ELSE 0 END) as active_servicios
       FROM courses`
    )
    .get();

  const seatStats = db
    .prepare(
      `SELECT
        COUNT(*) as upcoming_sessions,
        COALESCE(SUM(CASE WHEN capacity > booked_seats THEN capacity - booked_seats ELSE 0 END), 0) as open_seats
       FROM sessions s
       JOIN courses c ON c.id = s.course_id
       WHERE s.status != 'cancelled' AND c.active = 1 AND s.session_date >= date('now', 'localtime')`
    )
    .get();

  const featuredCourses = db
    .prepare('SELECT * FROM courses WHERE active = 1 AND featured = 1 ORDER BY id ASC')
    .all()
    .map(hydrateCourse);

  res.json({
    studio: {
      name: 'Lörien Cerámica',
      location: 'Capital Federal, Buenos Aires',
      neighborhood: 'Palermo · CABA',
      currency: 'ARS',
    },
    stats: {
      activeTalleres: courseStats.active_talleres || 0,
      activeSeminarios: courseStats.active_seminarios || 0,
      activeServicios: courseStats.active_servicios || 0,
      upcomingSessions: seatStats.upcoming_sessions || 0,
      openSeats: seatStats.open_seats || 0,
    },
    featuredCourses,
  });
});

app.get('/api/courses', (req, res) => {
  const { category, level, technique, search, featured } = req.query;
  const conditions = ['active = 1'];
  const params = [];

  if (category && category !== 'todos') {
    conditions.push('category = ?');
    params.push(category);
  }
  if (level && level !== 'todos') {
    conditions.push('level = ?');
    params.push(level);
  }
  if (technique && technique !== 'todas') {
    conditions.push('technique = ?');
    params.push(technique);
  }
  if (featured === 'true') {
    conditions.push('featured = 1');
  }
  if (search && String(search).trim()) {
    conditions.push('(title LIKE ? OR short_description LIKE ? OR technique LIKE ? OR instructor LIKE ?)');
    const q = `%${String(search).trim()}%`;
    params.push(q, q, q, q);
  }

  const rows = db
    .prepare(`SELECT * FROM courses WHERE ${conditions.join(' AND ')} ORDER BY featured DESC, id ASC`)
    .all(...params);

  res.json({ courses: rows.map(hydrateCourse) });
});

app.get('/api/courses/:slugOrId', (req, res) => {
  const { slugOrId } = req.params;
  const isNumeric = /^\d+$/.test(slugOrId);
  const row = isNumeric
    ? db.prepare('SELECT * FROM courses WHERE id = ?').get(Number(slugOrId))
    : db.prepare('SELECT * FROM courses WHERE slug = ?').get(slugOrId);

  if (!row) {
    return res.status(404).json({ error: 'Taller o seminario no encontrado.' });
  }
  res.json({ course: hydrateCourse(row) });
});

app.get('/api/calendar', (req, res) => {
  const { month, category } = req.query;
  const conditions = ["s.status != 'cancelled'", 'c.active = 1'];
  const params = [];

  if (month && /^\d{4}-\d{2}$/.test(String(month))) {
    conditions.push("strftime('%Y-%m', s.session_date) = ?");
    params.push(String(month));
  }
  if (category && category !== 'todos') {
    conditions.push('c.category = ?');
    params.push(String(category));
  }

  const rows = db
    .prepare(
      `SELECT
        s.*,
        c.slug as course_slug,
        c.title as course_title,
        c.category as course_category,
        c.technique as course_technique,
        c.level as course_level,
        c.price_ars as course_price_ars,
        c.duration_label as course_duration_label,
        c.instructor as course_instructor,
        c.image_url as course_image_url
       FROM sessions s
       JOIN courses c ON c.id = s.course_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY s.session_date ASC, s.start_time ASC`
    )
    .all(...params)
    .map((r) => ({
      ...r,
      available_seats: Math.max(0, r.capacity - r.booked_seats),
    }));

  res.json({ sessions: rows });
});

// Create enrollment (atomic seat verification & booking)
app.post('/api/enrollments', (req, res) => {
  const {
    sessionId,
    fullName,
    email,
    phone,
    seats = 1,
    experienceLevel = 'Sin experiencia previa',
    paymentMethod = 'transferencia',
    notes = '',
  } = req.body || {};

  const numSeats = Math.max(1, Math.min(6, Number(seats) || 1));

  if (!sessionId || !fullName?.trim() || !email?.trim() || !phone?.trim()) {
    return res.status(400).json({ error: 'Por favor completá todos los campos obligatorios (fecha, nombre, email y teléfono).' });
  }
  if (!['transferencia', 'mercadopago', 'sena_atelier'].includes(paymentMethod)) {
    return res.status(400).json({ error: 'Método de pago inválido.' });
  }

  try {
    db.exec('BEGIN IMMEDIATE');

    const session = db
      .prepare(
        `SELECT s.*, c.title as course_title, c.price_ars, c.category, c.duration_label, c.slug as course_slug
         FROM sessions s
         JOIN courses c ON c.id = s.course_id
         WHERE s.id = ? AND c.active = 1`
      )
      .get(Number(sessionId));

    if (!session || session.status === 'cancelled') {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: 'La fecha seleccionada no está disponible.' });
    }

    const available = session.capacity - session.booked_seats;
    if (available < numSeats) {
      db.exec('ROLLBACK');
      return res.status(409).json({
        error:
          available <= 0
            ? 'Esta fecha ya completó todos sus cupos. Elegí otro horario en el calendario.'
            : `Solo quedan ${available} cupo(s) disponibles para esta fecha.`,
      });
    }

    const baseTotal = session.price_ars * numSeats;
    const discountArs = paymentMethod === 'transferencia' ? Math.round(baseTotal * 0.1) : 0;
    const totalArs = baseTotal - discountArs;
    const amountDueNowArs = paymentMethod === 'sena_atelier' ? Math.round(totalArs * 0.5) : totalArs;

    const bookingCode = generateCode('LOR');
    const newBooked = session.booked_seats + numSeats;
    const newStatus = newBooked >= session.capacity ? 'full' : 'open';

    db.prepare('UPDATE sessions SET booked_seats = ?, status = ? WHERE id = ?').run(
      newBooked,
      newStatus,
      session.id
    );

    const insertRes = db
      .prepare(
        `INSERT INTO enrollments (
          booking_code, session_id, course_id, full_name, email, phone, seats,
          experience_level, payment_method, discount_ars, total_ars, amount_due_now_ars,
          payment_status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', ?)`
      )
      .run(
        bookingCode,
        session.id,
        session.course_id,
        fullName.trim(),
        email.trim().toLowerCase(),
        phone.trim(),
        numSeats,
        experienceLevel,
        paymentMethod,
        discountArs,
        totalArs,
        amountDueNowArs,
        String(notes || '').trim()
      );

    db.exec('COMMIT');

    const created = db
      .prepare(
        `SELECT e.*, s.session_date, s.start_time, s.end_time, s.location, s.schedule_note,
                c.title as course_title, c.category as course_category, c.duration_label
         FROM enrollments e
         JOIN sessions s ON s.id = e.session_id
         JOIN courses c ON c.id = e.course_id
         WHERE e.id = ?`
      )
      .get(Number(insertRes.lastInsertRowid));

    return res.status(201).json({
      message: '¡Tu inscripción en Lörien Cerámica fue registrada con éxito!',
      enrollment: created,
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    console.error('Error creating enrollment:', err);
    return res.status(500).json({ error: 'No pudimos completar tu inscripción. Intentá nuevamente.' });
  }
});

// Lookup enrollment by booking code or email
app.get('/api/enrollments/lookup', (req, res) => {
  const query = String(req.query.query || '').trim();
  if (!query) {
    return res.status(400).json({ error: 'Ingresá tu código de reserva (ej. LOR-2026-1042) o tu email.' });
  }

  const rows = db
    .prepare(
      `SELECT e.*, s.session_date, s.start_time, s.end_time, s.location, s.schedule_note,
              c.title as course_title, c.category as course_category, c.duration_label, c.image_url
       FROM enrollments e
       JOIN sessions s ON s.id = e.session_id
       JOIN courses c ON c.id = e.course_id
       WHERE UPPER(e.booking_code) = UPPER(?) OR LOWER(e.email) = LOWER(?)
       ORDER BY e.created_at DESC`
    )
    .all(query, query);

  res.json({ enrollments: rows });
});

// Student self-cancellation by booking code
app.post('/api/enrollments/:bookingCode/cancel', (req, res) => {
  const { bookingCode } = req.params;
  try {
    db.exec('BEGIN IMMEDIATE');
    const enrollment = db
      .prepare('SELECT * FROM enrollments WHERE UPPER(booking_code) = UPPER(?)')
      .get(bookingCode);

    if (!enrollment) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: 'No encontramos ninguna inscripción con ese código.' });
    }
    if (enrollment.payment_status === 'cancelado') {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: 'Esta inscripción ya fue cancelada anteriormente.' });
    }

    db.prepare("UPDATE enrollments SET payment_status = 'cancelado' WHERE id = ?").run(enrollment.id);

    const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(enrollment.session_id);
    if (session) {
      const updatedBooked = Math.max(0, session.booked_seats - enrollment.seats);
      const nextStatus = session.status === 'cancelled' ? 'cancelled' : updatedBooked >= session.capacity ? 'full' : 'open';
      db.prepare('UPDATE sessions SET booked_seats = ?, status = ? WHERE id = ?').run(
        updatedBooked,
        nextStatus,
        session.id
      );
    }

    db.exec('COMMIT');
    res.json({ message: 'Tu inscripción fue cancelada y los cupos fueron liberados.' });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    console.error(err);
    res.status(500).json({ error: 'Error al cancelar la inscripción.' });
  }
});

// Celebrations pricing & request creation (100% dynamic from SQLite)
app.get('/api/celebrations/pricing', (_req, res) => {
  res.json(getCelebrationConfigFromDb(true));
});

app.post('/api/celebrations', (req, res) => {
  const {
    eventTypeId,
    preferredDate,
    preferredTime = '17:00',
    guestsCount,
    durationId,
    durationHours,
    experienceId,
    addonIds = [],
    contactName,
    contactEmail,
    contactPhone,
    companyOrGroup = '',
    notes = '',
  } = req.body || {};

  if (!eventTypeId || !preferredDate || !contactName?.trim() || !contactEmail?.trim() || !contactPhone?.trim()) {
    return res.status(400).json({ error: 'Completá fecha tentativa, nombre, email y WhatsApp para enviar tu solicitud.' });
  }

  const scheduleCheck = validateCelebrationDateTime(preferredDate, preferredTime);
  if (!scheduleCheck.ok) {
    return res.status(400).json({ error: scheduleCheck.error, code: scheduleCheck.code });
  }

  const cfg = getCelebrationConfigFromDb(true);
  const quote = calculateCelebrationQuote({
    ...cfg,
    eventTypeId,
    guestsCount,
    durationId,
    durationHours,
    experienceId,
    addonIds: Array.isArray(addonIds) ? addonIds : [],
  });

  const requestCode = generateCode('CEL');
  const addonLabels = quote.addonsBreakdown.map((a) => a.label);

  const insertRes = db
    .prepare(
      `INSERT INTO celebration_requests (
        request_code, event_type, event_title, preferred_date, preferred_time,
        guests_count, duration_hours, experience_package, addons_json,
        estimated_total_ars, price_per_person_ars, contact_name, contact_email,
        contact_phone, company_or_group, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      requestCode,
      quote.eventType.id,
      quote.eventType.label,
      preferredDate,
      preferredTime,
      quote.guests,
      quote.duration.hours,
      quote.experience.label,
      JSON.stringify(addonLabels),
      quote.estimatedTotalArs,
      quote.pricePerPersonArs,
      contactName.trim(),
      contactEmail.trim().toLowerCase(),
      contactPhone.trim(),
      String(companyOrGroup || '').trim(),
      String(notes || '').trim()
    );

  const created = db
    .prepare('SELECT * FROM celebration_requests WHERE id = ?')
    .get(Number(insertRes.lastInsertRowid));

  res.status(201).json({
    message: '¡Recibimos tu solicitud de celebración especial! Te contactaremos en menos de 24 hs.',
    request: {
      ...created,
      addons: JSON.parse(created.addons_json || '[]'),
    },
    quote,
  });
});

app.post('/api/newsletter', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Ingresá un correo electrónico válido.' });
  }
  try {
    db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)').run(email);
    res.status(201).json({ message: '¡Gracias por sumarte a la comunidad de Lörien Cerámica!' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No pudimos registrar tu suscripción.' });
  }
});

// --- Admin API ---

app.post('/api/admin/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Clave incorrecta. Verificá tu acceso al panel del atelier.' });
  }
  const token = signToken({ role: 'admin', studio: 'Lörien Cerámica' });
  res.json({ token, studio: 'Lörien Cerámica' });
});

app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
  const enrollmentsSummary = db
    .prepare(
      `SELECT
        COUNT(*) as total_enrollments,
        SUM(CASE WHEN payment_status != 'cancelado' THEN seats ELSE 0 END) as active_seats,
        COALESCE(SUM(CASE WHEN payment_status IN ('pagado', 'senado', 'pendiente') THEN total_ars ELSE 0 END), 0) as projected_revenue_ars,
        COALESCE(SUM(CASE WHEN payment_status = 'pagado' THEN total_ars WHEN payment_status = 'senado' THEN amount_due_now_ars ELSE 0 END), 0) as collected_revenue_ars
       FROM enrollments`
    )
    .get();

  const capacitySummary = db
    .prepare(
      `SELECT
        COALESCE(SUM(capacity), 0) as total_capacity,
        COALESCE(SUM(booked_seats), 0) as total_booked
       FROM sessions WHERE status != 'cancelled'`
    )
    .get();

  const celebrationsSummary = db
    .prepare(
      `SELECT
        COUNT(*) as total_requests,
        SUM(CASE WHEN status = 'nueva' THEN 1 ELSE 0 END) as pending_requests,
        SUM(CASE WHEN status = 'confirmada' THEN 1 ELSE 0 END) as confirmed_requests,
        COALESCE(SUM(CASE WHEN status != 'rechazada' THEN estimated_total_ars ELSE 0 END), 0) as celebrations_pipeline_ars
       FROM celebration_requests`
    )
    .get();

  const occupancyPct =
    capacitySummary.total_capacity > 0
      ? Math.round((capacitySummary.total_booked / capacitySummary.total_capacity) * 100)
      : 0;

  res.json({
    kpis: {
      totalEnrollments: enrollmentsSummary.total_enrollments || 0,
      activeSeats: enrollmentsSummary.active_seats || 0,
      projectedRevenueArs: enrollmentsSummary.projected_revenue_ars || 0,
      collectedRevenueArs: enrollmentsSummary.collected_revenue_ars || 0,
      occupancyPct,
      totalCelebrationRequests: celebrationsSummary.total_requests || 0,
      pendingCelebrationRequests: celebrationsSummary.pending_requests || 0,
      confirmedCelebrationRequests: celebrationsSummary.confirmed_requests || 0,
      celebrationsPipelineArs: celebrationsSummary.celebrations_pipeline_ars || 0,
    },
  });
});

// Image upload for Admin (saves locally in server/uploads)
app.post('/api/admin/upload', requireAdmin, (req, res) => {
  const { dataUrl } = req.body || {};
  if (!dataUrl || typeof dataUrl !== 'string') {
    return res.status(400).json({ error: 'No se recibió ninguna imagen.' });
  }
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return res.status(400).json({ error: 'Formato inválido. Usá archivos JPG, PNG o WebP.' });
  }
  const mime = match[1];
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 7 * 1024 * 1024) {
    return res.status(400).json({ error: 'La imagen supera el límite de 7 MB.' });
  }
  const fileName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(uploadsDir, fileName), buffer);
  res.status(201).json({ url: `/uploads/${fileName}` });
});

app.get('/api/admin/courses', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM courses ORDER BY id DESC').all();
  res.json({ courses: rows.map(hydrateCourse) });
});

app.post('/api/admin/courses', requireAdmin, (req, res) => {
  const {
    title,
    category = 'taller',
    technique = 'Modelado Manual',
    level = 'Todos los niveles',
    shortDescription,
    description,
    priceArs,
    durationLabel,
    instructor = 'Sofía Mendizábal',
    instructorRole = 'Docente Atelier Lörien',
    imageUrl = '/images/workshop-handbuilding.jpg',
    includes = [],
    featured = false,
  } = req.body || {};

  if (!title?.trim() || !shortDescription?.trim() || !priceArs || !durationLabel?.trim()) {
    return res.status(400).json({ error: 'Completá título, resumen, precio en ARS y duración.' });
  }

  const validCategory = ['taller', 'seminario', 'servicio'].includes(category) ? category : 'taller';

  const baseSlug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const slug = `${baseSlug || 'propuesta'}-${crypto.randomInt(100, 999)}`;

  const result = db
    .prepare(
      `INSERT INTO courses (
        slug, title, category, technique, level, short_description, description,
        price_ars, duration_label, instructor, instructor_role, image_url, includes_json, featured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      slug,
      title.trim(),
      validCategory,
      technique.trim(),
      level.trim(),
      shortDescription.trim(),
      (description || shortDescription).trim(),
      Math.max(0, Math.round(Number(priceArs))),
      durationLabel.trim(),
      instructor.trim(),
      instructorRole.trim(),
      imageUrl.trim() || '/images/workshop-handbuilding.jpg',
      JSON.stringify(Array.isArray(includes) ? includes : []),
      featured ? 1 : 0
    );

  const created = db.prepare('SELECT * FROM courses WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ course: hydrateCourse(created) });
});

app.patch('/api/admin/courses/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Propuesta no encontrada.' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'No se recibieron campos para actualizar.' });
  }

  const {
    title,
    category,
    technique,
    level,
    priceArs,
    active,
    featured,
    durationLabel,
    shortDescription,
    description,
    instructor,
    instructorRole,
    imageUrl,
    includes,
  } = body;

  const nextCategory =
    category !== undefined && ['taller', 'seminario', 'servicio'].includes(category)
      ? category
      : existing.category;

  db.prepare(
    `UPDATE courses
     SET title = ?, category = ?, technique = ?, level = ?, price_ars = ?, active = ?, featured = ?,
         duration_label = ?, short_description = ?, description = ?, instructor = ?, instructor_role = ?,
         image_url = ?, includes_json = ?
     WHERE id = ?`
  ).run(
    title !== undefined ? String(title).trim() : existing.title,
    nextCategory,
    technique !== undefined ? String(technique).trim() : existing.technique,
    level !== undefined ? String(level).trim() : existing.level,
    priceArs !== undefined ? Math.max(0, Math.round(Number(priceArs))) : existing.price_ars,
    active !== undefined ? (active ? 1 : 0) : existing.active,
    featured !== undefined ? (featured ? 1 : 0) : existing.featured,
    durationLabel !== undefined ? String(durationLabel).trim() : existing.duration_label,
    shortDescription !== undefined ? String(shortDescription).trim() : existing.short_description,
    description !== undefined ? String(description).trim() : existing.description,
    instructor !== undefined ? String(instructor).trim() : existing.instructor,
    instructorRole !== undefined ? String(instructorRole).trim() : existing.instructor_role,
    imageUrl !== undefined ? String(imageUrl).trim() : existing.image_url,
    includes !== undefined ? JSON.stringify(Array.isArray(includes) ? includes : []) : existing.includes_json,
    id
  );

  const updated = db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
  res.json({ course: hydrateCourse(updated) });
});

app.delete('/api/admin/courses/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, title FROM courses WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Propuesta no encontrada.' });
  }
  db.prepare('DELETE FROM courses WHERE id = ?').run(id);
  res.json({ message: `"${existing.title}" fue eliminado correctamente.` });
});

app.post('/api/admin/courses/:id/sessions', requireAdmin, (req, res) => {
  const courseId = Number(req.params.id);
  const course = db.prepare('SELECT id FROM courses WHERE id = ?').get(courseId);
  if (!course) {
    return res.status(404).json({ error: 'Curso no encontrado.' });
  }

  const { sessionDate, startTime = '18:30', endTime = '21:00', scheduleNote = '', capacity = 10 } = req.body || {};
  if (!sessionDate) {
    return res.status(400).json({ error: 'Indicá una fecha para la nueva sesión.' });
  }

  const result = db
    .prepare(
      `INSERT INTO sessions (course_id, session_date, start_time, end_time, schedule_note, capacity, booked_seats, status)
       VALUES (?, ?, ?, ?, ?, ?, 0, 'open')`
    )
    .run(courseId, sessionDate, startTime, endTime, scheduleNote.trim(), Math.max(1, Math.round(Number(capacity) || 10)));

  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ session: { ...session, available_seats: session.capacity } });
});

app.patch('/api/admin/sessions/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Fecha / turno no encontrado.' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'No se recibieron datos de fecha para actualizar.' });
  }

  const { sessionDate, startTime, endTime, scheduleNote, capacity, status } = body;
  const nextCap = capacity !== undefined ? Math.max(1, Math.round(Number(capacity))) : existing.capacity;
  const nextStatus =
    status && ['open', 'full', 'cancelled'].includes(status)
      ? status
      : existing.booked_seats >= nextCap
      ? 'full'
      : 'open';

  db.prepare(
    `UPDATE sessions
     SET session_date = ?, start_time = ?, end_time = ?, schedule_note = ?, capacity = ?, status = ?
     WHERE id = ?`
  ).run(
    sessionDate !== undefined ? String(sessionDate) : existing.session_date,
    startTime !== undefined ? String(startTime) : existing.start_time,
    endTime !== undefined ? String(endTime) : existing.end_time,
    scheduleNote !== undefined ? String(scheduleNote).trim() : existing.schedule_note,
    nextCap,
    nextStatus,
    id
  );

  const updated = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  res.json({ session: { ...updated, available_seats: Math.max(0, updated.capacity - updated.booked_seats) } });
});

app.delete('/api/admin/sessions/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM sessions WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Fecha / turno no encontrado.' });
  }
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
  res.json({ message: 'Fecha eliminada del calendario.' });
});

app.get('/api/admin/enrollments', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT e.*, s.session_date, s.start_time, s.end_time, c.title as course_title, c.category as course_category
       FROM enrollments e
       JOIN sessions s ON s.id = e.session_id
       JOIN courses c ON c.id = e.course_id
       ORDER BY e.created_at DESC`
    )
    .all();

  res.json({ enrollments: rows });
});

app.patch('/api/admin/enrollments/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const { paymentStatus } = req.body || {};
  if (!['pendiente', 'senado', 'pagado', 'cancelado'].includes(paymentStatus)) {
    return res.status(400).json({ error: 'Estado de pago inválido.' });
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const enrollment = db.prepare('SELECT * FROM enrollments WHERE id = ?').get(id);
    if (!enrollment) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: 'Inscripción no encontrada.' });
    }

    const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(enrollment.session_id);
    const wasCancelled = enrollment.payment_status === 'cancelado';
    const becomingCancelled = paymentStatus === 'cancelado';

    if (!wasCancelled && becomingCancelled && session) {
      const nextBooked = Math.max(0, session.booked_seats - enrollment.seats);
      db.prepare('UPDATE sessions SET booked_seats = ?, status = ? WHERE id = ?').run(
        nextBooked,
        nextBooked >= session.capacity ? 'full' : 'open',
        session.id
      );
    } else if (wasCancelled && !becomingCancelled && session) {
      if (session.capacity - session.booked_seats < enrollment.seats) {
        db.exec('ROLLBACK');
        return res.status(409).json({ error: 'No hay cupos suficientes para reactivar esta inscripción.' });
      }
      const nextBooked = session.booked_seats + enrollment.seats;
      db.prepare('UPDATE sessions SET booked_seats = ?, status = ? WHERE id = ?').run(
        nextBooked,
        nextBooked >= session.capacity ? 'full' : 'open',
        session.id
      );
    }

    db.prepare('UPDATE enrollments SET payment_status = ? WHERE id = ?').run(paymentStatus, id);
    db.exec('COMMIT');

    if (paymentStatus === 'pagado') {
      ensureAttendancesForPaidEnrollment(id);
    }

    const updated = db
      .prepare(
        `SELECT e.*, s.session_date, s.start_time, s.end_time, c.title as course_title, c.category as course_category
         FROM enrollments e
         JOIN sessions s ON s.id = e.session_id
         JOIN courses c ON c.id = e.course_id
         WHERE e.id = ?`
      )
      .get(id);
    res.json({ enrollment: updated });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    console.error(err);
    res.status(500).json({ error: 'No pudimos actualizar la inscripción.' });
  }
});

app.delete('/api/admin/enrollments/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  try {
    db.exec('BEGIN IMMEDIATE');
    const enrollment = db.prepare('SELECT * FROM enrollments WHERE id = ?').get(id);
    if (!enrollment) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: 'Inscripción no encontrada.' });
    }

    if (enrollment.payment_status !== 'cancelado') {
      const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(enrollment.session_id);
      if (session) {
        const nextBooked = Math.max(0, session.booked_seats - (enrollment.seats || 1));
        const nextStatus =
          session.status === 'cancelled'
            ? 'cancelled'
            : nextBooked >= session.capacity
            ? 'full'
            : 'open';
        db.prepare('UPDATE sessions SET booked_seats = ?, status = ? WHERE id = ?').run(
          nextBooked,
          nextStatus,
          session.id
        );
      }
    }

    db.prepare('DELETE FROM class_attendances WHERE enrollment_id = ?').run(id);
    db.prepare('DELETE FROM enrollments WHERE id = ?').run(id);
    db.exec('COMMIT');

    res.json({ message: `La inscripción de ${enrollment.full_name} fue eliminada correctamente.` });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    console.error(err);
    res.status(500).json({ error: 'No pudimos eliminar la inscripción.' });
  }
});

// Admin CRUD for Celebration Packages (Catálogo de Celebraciones)
app.get('/api/admin/celebration-packages', requireAdmin, (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM celebration_packages ORDER BY sort_order ASC, id DESC')
    .all()
    .map(hydrateCelebrationPackage);
  res.json({ packages: rows });
});

app.post('/api/admin/celebration-packages', requireAdmin, (req, res) => {
  const {
    label,
    tagline,
    description = '',
    basePricePerPersonArs,
    imageUrl = '/images/celebration-event.jpg',
    availableDatesNote = 'Viernes, Sábados y Domingos · A coordinar',
    active = true,
  } = req.body || {};

  if (!label?.trim() || !tagline?.trim() || !basePricePerPersonArs) {
    return res.status(400).json({ error: 'Completá nombre, descripción corta y precio base ARS por persona.' });
  }

  const baseSlug = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const slug = `${baseSlug || 'celebracion'}-${crypto.randomInt(100, 999)}`;

  const result = db
    .prepare(
      `INSERT INTO celebration_packages (
        slug, label, tagline, description, base_price_per_person_ars, image_url, available_dates_note, active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      slug,
      label.trim(),
      tagline.trim(),
      description.trim(),
      Math.max(0, Math.round(Number(basePricePerPersonArs))),
      imageUrl.trim() || '/images/celebration-event.jpg',
      availableDatesNote.trim(),
      active ? 1 : 0
    );

  const created = db.prepare('SELECT * FROM celebration_packages WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ package: hydrateCelebrationPackage(created) });
});

app.patch('/api/admin/celebration-packages/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM celebration_packages WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Propuesta de celebración no encontrada.' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'No se recibieron campos para actualizar.' });
  }

  const {
    label,
    tagline,
    description,
    basePricePerPersonArs,
    imageUrl,
    availableDatesNote,
    active,
  } = body;

  db.prepare(
    `UPDATE celebration_packages
     SET label = ?, tagline = ?, description = ?, base_price_per_person_ars = ?,
         image_url = ?, available_dates_note = ?, active = ?
     WHERE id = ?`
  ).run(
    label !== undefined ? String(label).trim() : existing.label,
    tagline !== undefined ? String(tagline).trim() : existing.tagline,
    description !== undefined ? String(description).trim() : existing.description,
    basePricePerPersonArs !== undefined
      ? Math.max(0, Math.round(Number(basePricePerPersonArs)))
      : existing.base_price_per_person_ars,
    imageUrl !== undefined ? String(imageUrl).trim() : existing.image_url,
    availableDatesNote !== undefined ? String(availableDatesNote).trim() : existing.available_dates_note,
    active !== undefined ? (active ? 1 : 0) : existing.active,
    id
  );

  const updated = db.prepare('SELECT * FROM celebration_packages WHERE id = ?').get(id);
  res.json({ package: hydrateCelebrationPackage(updated) });
});

app.delete('/api/admin/celebration-packages/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, label FROM celebration_packages WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Propuesta de celebración no encontrada.' });
  }
  db.prepare('DELETE FROM celebration_packages WHERE id = ?').run(id);
  res.json({ message: `Celebración "${existing.label}" eliminada.` });
});

app.get('/api/admin/celebrations', requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM celebration_requests ORDER BY created_at DESC').all().map((r) => ({
    ...r,
    addons: JSON.parse(r.addons_json || '[]'),
  }));
  res.json({ requests: rows });
});

app.patch('/api/admin/celebrations/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM celebration_requests WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Solicitud no encontrada.' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (Object.keys(body).length === 0) {
    return res.status(400).json({ error: 'No se recibieron campos para actualizar.' });
  }

  const {
    status,
    adminNotes,
    preferredDate,
    preferredTime,
    guestsCount,
    estimatedTotalArs,
    eventTitle,
    notes,
  } = body;

  const nextStatus = ['nueva', 'presupuestada', 'confirmada', 'rechazada'].includes(status)
    ? status
    : existing.status;

  const nextGuests =
    guestsCount !== undefined ? Math.max(1, Math.round(Number(guestsCount))) : existing.guests_count;
  const nextTotal =
    estimatedTotalArs !== undefined
      ? Math.max(0, Math.round(Number(estimatedTotalArs)))
      : existing.estimated_total_ars;
  const nextPerPerson = Math.round(nextTotal / nextGuests);

  db.prepare(
    `UPDATE celebration_requests
     SET status = ?, admin_notes = ?, preferred_date = ?, preferred_time = ?,
         guests_count = ?, estimated_total_ars = ?, price_per_person_ars = ?,
         event_title = ?, notes = ?
     WHERE id = ?`
  ).run(
    nextStatus,
    adminNotes !== undefined ? String(adminNotes) : existing.admin_notes,
    preferredDate !== undefined ? String(preferredDate) : existing.preferred_date,
    preferredTime !== undefined ? String(preferredTime) : existing.preferred_time,
    nextGuests,
    nextTotal,
    nextPerPerson,
    eventTitle !== undefined ? String(eventTitle).trim() : existing.event_title,
    notes !== undefined ? String(notes) : existing.notes,
    id
  );

  const updated = db.prepare('SELECT * FROM celebration_requests WHERE id = ?').get(id);
  res.json({
    request: {
      ...updated,
      addons: JSON.parse(updated.addons_json || '[]'),
    },
  });
});

app.delete('/api/admin/celebrations/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, request_code FROM celebration_requests WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Solicitud no encontrada.' });
  }
  db.prepare('DELETE FROM celebration_requests WHERE id = ?').run(id);
  res.json({ message: `Solicitud ${existing.request_code} eliminada.` });
});

// --- Admin Celebration Configurator Settings (4 Sections) ---

function makeSlug(text, fallback) {
  const base = String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${base || fallback}-${crypto.randomInt(100, 999)}`;
}

app.get('/api/admin/celebration-config', requireAdmin, (_req, res) => {
  res.json(getCelebrationConfigFromDb(false));
});

// 1. Guest Slider Settings
app.put('/api/admin/celebration-config/guests', requireAdmin, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const minGuests = Math.max(1, Math.round(Number(body.minGuests)));
  const maxGuests = Math.max(1, Math.round(Number(body.maxGuests)));
  const defaultGuests = Math.round(Number(body.defaultGuests));

  if (!Number.isFinite(minGuests) || !Number.isFinite(maxGuests) || !Number.isFinite(defaultGuests)) {
    return res.status(400).json({ error: 'Ingresá valores numéricos válidos para mínimo, máximo y valor por defecto.' });
  }
  if (maxGuests < minGuests) {
    return res.status(400).json({ error: 'La cantidad máxima no puede ser menor que la mínima.' });
  }
  const clampedDefault = Math.min(maxGuests, Math.max(minGuests, defaultGuests));

  db.prepare(
    `INSERT INTO celebration_guest_settings (id, min_guests, max_guests, default_guests, updated_at)
     VALUES (1, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       min_guests = excluded.min_guests,
       max_guests = excluded.max_guests,
       default_guests = excluded.default_guests,
       updated_at = datetime('now')`
  ).run(minGuests, maxGuests, clampedDefault);

  res.json({
    message: 'Configuración de invitados guardada.',
    minGuests,
    maxGuests,
    defaultGuests: clampedDefault,
  });
});

// 2. Durations CRUD
app.post('/api/admin/celebration-config/durations', requireAdmin, (req, res) => {
  const { name, hours = 2.5, shortDescription = '', priceAdjustmentArs = 0, active = true } = req.body || {};
  if (!String(name || '').trim()) {
    return res.status(400).json({ error: 'Ingresá el nombre de la duración (ej. "2:30 hs").' });
  }
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM celebration_durations').get().m;
  const parsedHours = Number(hours) > 0 ? Number(hours) : 2.5;
  const result = db
    .prepare(
      `INSERT INTO celebration_durations (name, hours, short_description, price_adjustment_ars, active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(name).trim(),
      parsedHours,
      String(shortDescription || '').trim(),
      Math.max(0, Math.round(Number(priceAdjustmentArs) || 0)),
      active ? 1 : 0,
      maxOrder + 1
    );
  res.status(201).json({ id: Number(result.lastInsertRowid), config: getCelebrationConfigFromDb(false) });
});

app.patch('/api/admin/celebration-config/durations/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM celebration_durations WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Duración no encontrada.' });

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (Object.keys(body).length === 0) return res.status(400).json({ error: 'No se recibieron cambios.' });

  db.prepare(
    `UPDATE celebration_durations
     SET name = ?, hours = ?, short_description = ?, price_adjustment_ars = ?, active = ?
     WHERE id = ?`
  ).run(
    body.name !== undefined ? String(body.name).trim() : existing.name,
    body.hours !== undefined && Number(body.hours) > 0 ? Number(body.hours) : existing.hours,
    body.shortDescription !== undefined ? String(body.shortDescription).trim() : existing.short_description,
    body.priceAdjustmentArs !== undefined
      ? Math.max(0, Math.round(Number(body.priceAdjustmentArs) || 0))
      : existing.price_adjustment_ars,
    body.active !== undefined ? (body.active ? 1 : 0) : existing.active,
    id
  );
  res.json({ config: getCelebrationConfigFromDb(false) });
});

app.delete('/api/admin/celebration-config/durations/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM celebration_durations WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Duración no encontrada.' });
  db.prepare('DELETE FROM celebration_durations WHERE id = ?').run(id);
  res.json({ message: 'Duración eliminada.', config: getCelebrationConfigFromDb(false) });
});

// 3. Ceramic Experiences CRUD + Reorder
app.post('/api/admin/celebration-config/experiences', requireAdmin, (req, res) => {
  const {
    title,
    description = '',
    included = true,
    extraPerPersonArs = 0,
    active = true,
  } = req.body || {};
  if (!String(title || '').trim()) {
    return res.status(400).json({ error: 'Ingresá el título de la propuesta cerámica.' });
  }
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM celebration_experiences').get().m;
  const isIncluded = Boolean(included);
  const extraPrice = isIncluded ? 0 : Math.max(0, Math.round(Number(extraPerPersonArs) || 0));
  const result = db
    .prepare(
      `INSERT INTO celebration_experiences (slug, title, description, included, extra_price_per_person_ars, active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      makeSlug(title, 'propuesta'),
      String(title).trim(),
      String(description || '').trim(),
      isIncluded ? 1 : 0,
      extraPrice,
      active ? 1 : 0,
      maxOrder + 1
    );
  res.status(201).json({ id: Number(result.lastInsertRowid), config: getCelebrationConfigFromDb(false) });
});

app.patch('/api/admin/celebration-config/experiences/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM celebration_experiences WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Propuesta cerámica no encontrada.' });

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (Object.keys(body).length === 0) return res.status(400).json({ error: 'No se recibieron cambios.' });

  const nextIncluded = body.included !== undefined ? Boolean(body.included) : Boolean(existing.included);
  const nextExtra =
    body.extraPerPersonArs !== undefined
      ? Math.max(0, Math.round(Number(body.extraPerPersonArs) || 0))
      : existing.extra_price_per_person_ars;

  db.prepare(
    `UPDATE celebration_experiences
     SET title = ?, description = ?, included = ?, extra_price_per_person_ars = ?, active = ?
     WHERE id = ?`
  ).run(
    body.title !== undefined ? String(body.title).trim() : existing.title,
    body.description !== undefined ? String(body.description).trim() : existing.description,
    nextIncluded ? 1 : 0,
    nextIncluded ? 0 : nextExtra,
    body.active !== undefined ? (body.active ? 1 : 0) : existing.active,
    id
  );
  res.json({ config: getCelebrationConfigFromDb(false) });
});

app.post('/api/admin/celebration-config/experiences/reorder', requireAdmin, (req, res) => {
  const { orderedIds } = req.body || {};
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return res.status(400).json({ error: 'Lista de orden inválida.' });
  }
  const update = db.prepare('UPDATE celebration_experiences SET sort_order = ? WHERE id = ?');
  db.exec('BEGIN IMMEDIATE');
  try {
    orderedIds.forEach((expId, index) => {
      update.run(index + 1, Number(expId));
    });
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
  res.json({ config: getCelebrationConfigFromDb(false) });
});

app.delete('/api/admin/celebration-config/experiences/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM celebration_experiences WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Propuesta cerámica no encontrada.' });
  db.prepare('DELETE FROM celebration_experiences WHERE id = ?').run(id);
  res.json({ message: 'Propuesta eliminada.', config: getCelebrationConfigFromDb(false) });
});

// 4. Optional Add-ons CRUD
app.post('/api/admin/celebration-config/addons', requireAdmin, (req, res) => {
  const {
    title,
    description = '',
    type = 'per_person',
    priceArs = 0,
    active = true,
  } = req.body || {};
  if (!String(title || '').trim()) {
    return res.status(400).json({ error: 'Ingresá el título del opcional.' });
  }
  const pricingType = type === 'flat' ? 'flat' : 'per_person';
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM celebration_addons').get().m;
  const result = db
    .prepare(
      `INSERT INTO celebration_addons (slug, title, description, pricing_type, price_ars, active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      makeSlug(title, 'opcional'),
      String(title).trim(),
      String(description || '').trim(),
      pricingType,
      Math.max(0, Math.round(Number(priceArs) || 0)),
      active ? 1 : 0,
      maxOrder + 1
    );
  res.status(201).json({ id: Number(result.lastInsertRowid), config: getCelebrationConfigFromDb(false) });
});

app.patch('/api/admin/celebration-config/addons/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM celebration_addons WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Opcional no encontrado.' });

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  if (Object.keys(body).length === 0) return res.status(400).json({ error: 'No se recibieron cambios.' });

  const nextType =
    body.type !== undefined ? (body.type === 'flat' ? 'flat' : 'per_person') : existing.pricing_type;

  db.prepare(
    `UPDATE celebration_addons
     SET title = ?, description = ?, pricing_type = ?, price_ars = ?, active = ?
     WHERE id = ?`
  ).run(
    body.title !== undefined ? String(body.title).trim() : existing.title,
    body.description !== undefined ? String(body.description).trim() : existing.description,
    nextType,
    body.priceArs !== undefined ? Math.max(0, Math.round(Number(body.priceArs) || 0)) : existing.price_ars,
    body.active !== undefined ? (body.active ? 1 : 0) : existing.active,
    id
  );
  res.json({ config: getCelebrationConfigFromDb(false) });
});

app.delete('/api/admin/celebration-config/addons/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM celebration_addons WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Opcional no encontrado.' });
  db.prepare('DELETE FROM celebration_addons WHERE id = ?').run(id);
  res.json({ message: 'Opcional eliminado.', config: getCelebrationConfigFromDb(false) });
});

// --- Student Portal & Attendance API (Paid Students Only) ---

app.post('/api/student/register', (req, res) => {
  const { email, bookingCode, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanCode = String(bookingCode || '').trim().toUpperCase();

  if (!cleanEmail || !cleanCode || !password) {
    return res.status(400).json({ error: 'Completá tu email, código de reserva y contraseña.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
  }

  const enrollment = db
    .prepare(
      `SELECT * FROM enrollments
       WHERE LOWER(email) = LOWER(?) AND UPPER(booking_code) = UPPER(?)`
    )
    .get(cleanEmail, cleanCode);

  if (!enrollment) {
    return res.status(404).json({
      error: 'No encontramos una inscripción que coincida con ese email y código de reserva.',
    });
  }

  if (enrollment.payment_status !== 'pagado') {
    return res.status(403).json({
      error:
        'El acceso al Portal de Alumnas se habilita únicamente cuando tu inscripción figura como PAGADA. Apenas acreditemos tu pago podrás activar tu cuenta.',
    });
  }

  const existing = db
    .prepare('SELECT id FROM student_accounts WHERE LOWER(email) = LOWER(?)')
    .get(cleanEmail);
  if (existing) {
    return res.status(409).json({
      error: 'Ya tenés una cuenta activada con este email. Ingresá desde "Iniciar Sesión".',
    });
  }

  db.prepare(
    'INSERT INTO student_accounts (email, full_name, phone, password_hash) VALUES (?, ?, ?, ?)'
  ).run(cleanEmail, enrollment.full_name, enrollment.phone, hashPassword(password));

  syncStudentAttendancesForEmail(cleanEmail);

  const student = { email: cleanEmail, fullName: enrollment.full_name, phone: enrollment.phone };
  const token = signToken({ role: 'student', ...student });

  res.status(201).json({
    message: '¡Cuenta activada con éxito! Ya podés confirmar asistencia y gestionar tus turnos.',
    token,
    student,
  });
});

app.post('/api/student/login', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    return res.status(400).json({ error: 'Ingresá tu email y contraseña.' });
  }

  const account = db
    .prepare('SELECT * FROM student_accounts WHERE LOWER(email) = LOWER(?)')
    .get(cleanEmail);

  if (!account || !verifyPassword(password, account.password_hash)) {
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }

  const paidCheck = db
    .prepare("SELECT COUNT(*) as count FROM enrollments WHERE LOWER(email) = LOWER(?) AND payment_status = 'pagado'")
    .get(cleanEmail);

  if (!paidCheck || paidCheck.count === 0) {
    return res.status(403).json({
      error:
        'No tenés inscripciones pagadas activas en este momento. El portal de asistencia está reservado para alumnas con inscripción abonada.',
    });
  }

  syncStudentAttendancesForEmail(cleanEmail);

  const student = { email: account.email, fullName: account.full_name, phone: account.phone };
  const token = signToken({ role: 'student', ...student });

  res.json({ token, student });
});

app.get('/api/student/me', requireStudent, (req, res) => {
  const { email } = req.student;
  syncStudentAttendancesForEmail(email);

  const enrollments = db
    .prepare(
      `SELECT e.*, s.session_date, s.start_time, s.end_time, s.location,
              c.title as course_title, c.category as course_category, c.duration_label, c.technique, c.instructor
       FROM enrollments e
       JOIN sessions s ON s.id = e.session_id
       JOIN courses c ON c.id = e.course_id
       WHERE LOWER(e.email) = LOWER(?) AND e.payment_status = 'pagado'
       ORDER BY e.created_at DESC`
    )
    .all(email);

  const nowMs = Date.now();
  const attendances = db
    .prepare(
      `SELECT a.*, c.title as course_title, c.category as course_category, c.technique, c.instructor,
              e.booking_code, s.location
       FROM class_attendances a
       JOIN courses c ON c.id = a.course_id
       JOIN enrollments e ON e.id = a.enrollment_id
       JOIN sessions s ON s.id = a.session_id
       WHERE LOWER(a.student_email) = LOWER(?) AND e.payment_status = 'pagado'
       ORDER BY a.scheduled_date ASC, a.start_time ASC, a.class_number ASC`
    )
    .all(email)
    .map((row) => decorateAttendance(row, nowMs));

  res.json({
    student: req.student,
    policy: {
      cancelWindowHours: CANCEL_WINDOW_HOURS,
      description:
        'Podés cancelar tu asistencia hasta 3 horas antes del inicio del turno para reprogramar tu clase sin perderla. Si cancelás con menos de 3 horas de anticipación o no asistís, la clase se considera perdida.',
    },
    enrollments,
    attendances,
  });
});

app.post('/api/student/attendances/:id/confirm', requireStudent, (req, res) => {
  const attendanceId = Number(req.params.id);
  const row = db
    .prepare('SELECT * FROM class_attendances WHERE id = ? AND LOWER(student_email) = LOWER(?)')
    .get(attendanceId, req.student.email);

  if (!row) {
    return res.status(404).json({ error: 'Turno no encontrado en tu cuenta.' });
  }
  if (row.status !== 'pendiente') {
    return res.status(400).json({ error: 'Este turno ya fue gestionado anteriormente.' });
  }

  const hoursUntil = computeHoursUntilClass(row.scheduled_date, row.start_time);
  if (hoursUntil <= 0) {
    db.prepare("UPDATE class_attendances SET status = 'perdida', notes = 'Turno vencido' WHERE id = ?").run(row.id);
    return res.status(400).json({ error: 'Este turno ya comenzó o finalizó y figura como clase perdida.' });
  }

  db.prepare(
    "UPDATE class_attendances SET status = 'confirmada', confirmed_at = datetime('now') WHERE id = ?"
  ).run(row.id);

  const updated = db.prepare('SELECT * FROM class_attendances WHERE id = ?').get(row.id);
  res.json({
    message: '¡Asistencia confirmada! Te esperamos en el atelier con tu lugar preparado.',
    attendance: decorateAttendance(updated),
  });
});

app.post('/api/student/attendances/:id/cancel', requireStudent, (req, res) => {
  const attendanceId = Number(req.params.id);
  const row = db
    .prepare('SELECT * FROM class_attendances WHERE id = ? AND LOWER(student_email) = LOWER(?)')
    .get(attendanceId, req.student.email);

  if (!row) {
    return res.status(404).json({ error: 'Turno no encontrado en tu cuenta.' });
  }
  if (!['pendiente', 'confirmada'].includes(row.status)) {
    return res.status(400).json({ error: 'Este turno ya no puede cancelarse.' });
  }

  const hoursUntil = computeHoursUntilClass(row.scheduled_date, row.start_time);
  if (hoursUntil <= 0) {
    db.prepare(
      "UPDATE class_attendances SET status = 'perdida', cancelled_at = datetime('now'), notes = 'Turno ya iniciado' WHERE id = ?"
    ).run(row.id);
    return res.status(400).json({
      outcome: 'perdida',
      error: 'El turno ya comenzó. La clase se considera perdida y no puede reprogramarse.',
    });
  }

  if (hoursUntil >= CANCEL_WINDOW_HOURS) {
    db.prepare(
      "UPDATE class_attendances SET status = 'cancelada_reprogramable', cancelled_at = datetime('now'), notes = 'Cancelada con más de 3 hs de anticipación — Habilitada para reprogramar' WHERE id = ?"
    ).run(row.id);

    const updated = db.prepare('SELECT * FROM class_attendances WHERE id = ?').get(row.id);
    return res.json({
      outcome: 'reprogramable',
      message:
        'Cancelaste dentro del plazo (con más de 3 horas de anticipación). ¡Ya podés elegir un nuevo turno para reprogramar tu clase!',
      attendance: decorateAttendance(updated),
    });
  }

  // Less than 3 hours before class -> forfeited / lost class
  db.prepare(
    "UPDATE class_attendances SET status = 'perdida', cancelled_at = datetime('now'), notes = 'Cancelada con menos de 3 hs de anticipación — Clase perdida según reglamento' WHERE id = ?"
  ).run(row.id);

  const updated = db.prepare('SELECT * FROM class_attendances WHERE id = ?').get(row.id);
  return res.json({
    outcome: 'perdida',
    message:
      'Tu cancelación se registró con menos de 3 horas de anticipación. Según la política de Lörien Cerámica, la clase se considera perdida y no podrá reprogramarse.',
    attendance: decorateAttendance(updated),
  });
});

app.get('/api/student/attendances/:id/reschedule-options', requireStudent, (req, res) => {
  const attendanceId = Number(req.params.id);
  const att = db
    .prepare('SELECT * FROM class_attendances WHERE id = ? AND LOWER(student_email) = LOWER(?)')
    .get(attendanceId, req.student.email);

  if (!att) {
    return res.status(404).json({ error: 'Turno no encontrado.' });
  }
  if (att.status !== 'cancelada_reprogramable') {
    return res.status(400).json({ error: 'Esta clase no está habilitada para reprogramación.' });
  }

  const nowMs = Date.now();
  const options = db
    .prepare(
      `SELECT s.*, c.title as course_title, c.category as course_category, c.technique, c.instructor
       FROM sessions s
       JOIN courses c ON c.id = s.course_id
       WHERE s.status != 'cancelled' AND c.active = 1 AND s.capacity > s.booked_seats
       ORDER BY (CASE WHEN s.course_id = ? THEN 0 ELSE 1 END) ASC, s.session_date ASC, s.start_time ASC`
    )
    .all(att.course_id)
    .filter((s) => {
      const hrs = computeHoursUntilClass(s.session_date, s.start_time, nowMs);
      const isSameSlot = s.session_date === att.scheduled_date && s.start_time === att.start_time;
      return hrs >= CANCEL_WINDOW_HOURS && !isSameSlot;
    })
    .map((s) => ({
      ...s,
      available_seats: Math.max(0, s.capacity - s.booked_seats),
      same_course: s.course_id === att.course_id,
    }));

  res.json({ options });
});

app.post('/api/student/attendances/:id/reschedule', requireStudent, (req, res) => {
  const attendanceId = Number(req.params.id);
  const { targetSessionId } = req.body || {};

  if (!targetSessionId) {
    return res.status(400).json({ error: 'Elegí un turno disponible para reprogramar.' });
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const att = db
      .prepare('SELECT * FROM class_attendances WHERE id = ? AND LOWER(student_email) = LOWER(?)')
      .get(attendanceId, req.student.email);

    if (!att) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: 'Clase no encontrada.' });
    }
    if (att.status !== 'cancelada_reprogramable') {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: 'Solo podés reprogramar clases canceladas con al menos 3 horas de anticipación.' });
    }

    const target = db
      .prepare(
        `SELECT s.*, c.title as course_title FROM sessions s
         JOIN courses c ON c.id = s.course_id
         WHERE s.id = ? AND s.status != 'cancelled' AND c.active = 1`
      )
      .get(Number(targetSessionId));

    if (!target || target.capacity - target.booked_seats <= 0) {
      db.exec('ROLLBACK');
      return res.status(409).json({ error: 'El turno elegido ya no tiene lugares disponibles.' });
    }

    if (computeHoursUntilClass(target.session_date, target.start_time) < CANCEL_WINDOW_HOURS) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: 'Elegí un turno con al menos 3 horas de anticipación.' });
    }

    // Mark original class as rescheduled
    db.prepare(
      "UPDATE class_attendances SET status = 'reprogramada', notes = ? WHERE id = ?"
    ).run(`Reprogramada al ${target.session_date} ${target.start_time} hs`, att.id);

    // Insert new recovery attendance (confirmed directly)
    const insertRes = db
      .prepare(
        `INSERT INTO class_attendances (
          enrollment_id, student_email, course_id, session_id, class_number,
          scheduled_date, start_time, end_time, status, confirmed_at, rescheduled_from_id, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmada', datetime('now'), ?, ?)`
      )
      .run(
        att.enrollment_id,
        att.student_email,
        target.course_id,
        target.id,
        att.class_number,
        target.session_date,
        target.start_time,
        target.end_time,
        att.id,
        `Recuperación de clase reprogramada (turno original ${att.scheduled_date})`
      );

    db.exec('COMMIT');

    const created = db
      .prepare('SELECT * FROM class_attendances WHERE id = ?')
      .get(Number(insertRes.lastInsertRowid));

    res.status(201).json({
      message: '¡Turno reprogramado y confirmado! Te esperamos en tu nueva fecha.',
      attendance: decorateAttendance(created),
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    console.error(err);
    res.status(500).json({ error: 'No pudimos completar la reprogramación.' });
  }
});

// Admin view of all attendances
app.get('/api/admin/attendances', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT a.*, e.full_name as student_name, e.booking_code, e.phone as student_phone,
              c.title as course_title, c.category as course_category
       FROM class_attendances a
       JOIN enrollments e ON e.id = a.enrollment_id
       JOIN courses c ON c.id = a.course_id
       ORDER BY a.scheduled_date ASC, a.start_time ASC`
    )
    .all()
    .map((r) => decorateAttendance(r));

  res.json({ attendances: rows });
});

// Serve built client in production if present
const clientDist = path.resolve(__dirname, '../../client/dist');

if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Lörien Cerámica API escuchando en http://localhost:${PORT}`);
});
