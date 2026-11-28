import { Hono } from 'hono';
import { cors } from 'hono/cors';
import {
  addDaysToIso,
  computeHoursUntilClass,
  constantTimeStringEqual,
  getBuenosAiresTodayIso,
  hashPassword,
  randomHex,
  randomInt,
  signToken,
  verifyPassword,
  verifyToken,
} from './auth.js';
import { validateCelebrationDateTime } from './celebrationSchedule.js';
import { calculateCelebrationQuote } from './pricing.js';

const CANCEL_WINDOW_HOURS = 3;

const app = new Hono();

app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use('/api/*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store, no-cache, must-revalidate');
});

function generateCode(prefix) {
  const year = new Date().getUTCFullYear();
  return `${prefix}-${year}-${randomInt(1000, 10000)}`;
}

function makeSlug(text, fallback) {
  const base = String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `${base || fallback}-${randomInt(100, 1000)}`;
}

async function readJsonBody(c) {
  try {
    const body = await c.req.json();
    return body && typeof body === 'object' ? body : {};
  } catch {
    return {};
  }
}

async function hydrateCourses(db, courseRows) {
  if (!courseRows.length) return [];
  const ids = courseRows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');
  const sessRes = await db
    .prepare(
      `SELECT * FROM sessions
       WHERE course_id IN (${placeholders}) AND status != 'cancelled'
       ORDER BY session_date ASC, start_time ASC`
    )
    .bind(...ids)
    .all();

  const byCourse = new Map();
  for (const s of sessRes.results || []) {
    const list = byCourse.get(s.course_id) || [];
    list.push({
      ...s,
      available_seats: Math.max(0, s.capacity - s.booked_seats),
    });
    byCourse.set(s.course_id, list);
  }

  return courseRows.map((row) => {
    const sessions = byCourse.get(row.id) || [];
    let includes = [];
    try {
      includes = JSON.parse(row.includes_json || '[]');
    } catch {
      includes = [];
    }
    return {
      ...row,
      featured: Boolean(row.featured),
      active: Boolean(row.active),
      includes,
      sessions,
      total_available_seats: sessions.reduce((acc, s) => acc + s.available_seats, 0),
      next_session: sessions[0] || null,
    };
  });
}

async function hydrateCourse(db, courseRow) {
  const list = await hydrateCourses(db, [courseRow]);
  return list[0];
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

async function getCelebrationConfigFromDb(db, onlyActive = true) {
  const whereActive = onlyActive ? 'WHERE active = 1' : '';
  const [guestRow, pkgRes, durRes, expRes, addonRes] = await Promise.all([
    db.prepare('SELECT * FROM celebration_guest_settings WHERE id = 1').first(),
    db
      .prepare('SELECT * FROM celebration_packages WHERE active = 1 ORDER BY sort_order ASC, id ASC')
      .all(),
    db
      .prepare(`SELECT * FROM celebration_durations ${whereActive} ORDER BY sort_order ASC, id ASC`)
      .all(),
    db
      .prepare(`SELECT * FROM celebration_experiences ${whereActive} ORDER BY sort_order ASC, id ASC`)
      .all(),
    db
      .prepare(`SELECT * FROM celebration_addons ${whereActive} ORDER BY sort_order ASC, id ASC`)
      .all(),
  ]);

  const g = guestRow || { min_guests: 6, max_guests: 30, default_guests: 12 };

  return {
    currency: 'ARS',
    minGuests: g.min_guests,
    maxGuests: g.max_guests,
    defaultGuests: g.default_guests,
    eventTypes: (pkgRes.results || []).map((p) => ({
      dbId: p.id,
      id: p.slug,
      label: p.label,
      tagline: p.tagline,
      description: p.description,
      basePerPersonArs: p.base_price_per_person_ars,
      imageUrl: p.image_url,
      availableDatesNote: p.available_dates_note,
      active: Boolean(p.active),
    })),
    durations: (durRes.results || []).map((d) => ({
      id: d.id,
      name: d.name,
      hours: d.hours,
      shortDescription: d.short_description,
      label: d.short_description ? `${d.name} · ${d.short_description}` : d.name,
      priceAdjustmentArs: d.price_adjustment_ars,
      active: Boolean(d.active),
      sortOrder: d.sort_order,
    })),
    experiences: (expRes.results || []).map((ex) => ({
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
    })),
    addons: (addonRes.results || []).map((a) => ({
      dbId: a.id,
      id: a.slug,
      title: a.title,
      label: a.title,
      description: a.description,
      type: a.pricing_type,
      priceArs: a.price_ars,
      active: Boolean(a.active),
      sortOrder: a.sort_order,
    })),
  };
}

async function ensureAttendancesForPaidEnrollment(db, enrollmentId) {
  const enrollment = await db
    .prepare(
      `SELECT e.*, s.session_date, s.start_time, s.end_time, c.category
       FROM enrollments e
       JOIN sessions s ON s.id = e.session_id
       JOIN courses c ON c.id = e.course_id
       WHERE e.id = ?`
    )
    .bind(Number(enrollmentId))
    .first();

  if (!enrollment || enrollment.payment_status !== 'pagado') return;

  const existing = await db
    .prepare('SELECT id FROM class_attendances WHERE enrollment_id = ? LIMIT 1')
    .bind(enrollment.id)
    .first();
  if (existing) return;

  const totalClasses = enrollment.category === 'taller' ? 4 : 1;
  const stmts = [];
  for (let i = 0; i < totalClasses; i++) {
    const classDate = addDaysToIso(enrollment.session_date, i * 7);
    stmts.push(
      db
        .prepare(
          `INSERT INTO class_attendances (
            enrollment_id, student_email, course_id, session_id, class_number,
            scheduled_date, start_time, end_time, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pendiente')`
        )
        .bind(
          enrollment.id,
          enrollment.email.toLowerCase(),
          enrollment.course_id,
          enrollment.session_id,
          i + 1,
          classDate,
          enrollment.start_time,
          enrollment.end_time
        )
    );
  }
  if (stmts.length) await db.batch(stmts);
}

async function syncStudentAttendancesForEmail(db, email) {
  const paidRes = await db
    .prepare(
      "SELECT id FROM enrollments WHERE LOWER(email) = LOWER(?) AND payment_status = 'pagado'"
    )
    .bind(email)
    .all();
  for (const row of paidRes.results || []) {
    await ensureAttendancesForPaidEnrollment(db, row.id);
  }

  const pendingRes = await db
    .prepare(
      `SELECT id, scheduled_date, start_time FROM class_attendances
       WHERE LOWER(student_email) = LOWER(?) AND status = 'pendiente'`
    )
    .bind(email)
    .all();

  const nowMs = Date.now();
  const overdueStmts = [];
  for (const row of pendingRes.results || []) {
    if (computeHoursUntilClass(row.scheduled_date, row.start_time, nowMs) <= 0) {
      overdueStmts.push(
        db
          .prepare(
            "UPDATE class_attendances SET status = 'perdida', notes = 'Clase vencida sin confirmación previa' WHERE id = ?"
          )
          .bind(row.id)
      );
    }
  }
  if (overdueStmts.length) await db.batch(overdueStmts);
}

function decorateAttendance(row, nowMs = Date.now()) {
  const hoursUntil = computeHoursUntilClass(row.scheduled_date, row.start_time, nowMs);
  const activeUpcoming =
    (row.status === 'pendiente' || row.status === 'confirmada') && hoursUntil > 0;
  return {
    ...row,
    hours_until_class: Number(hoursUntil.toFixed(2)),
    can_confirm: row.status === 'pendiente' && hoursUntil > 0,
    can_cancel_with_reschedule: activeUpcoming && hoursUntil >= CANCEL_WINDOW_HOURS,
    will_forfeit_if_cancelled: activeUpcoming && hoursUntil < CANCEL_WINDOW_HOURS,
    can_reschedule: row.status === 'cancelada_reprogramable',
  };
}

// --- Auth Middlewares ---

async function requireAdmin(c, next) {
  const auth = c.req.header('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const payload = await verifyToken(token, c.env.LORIEN_TOKEN_SECRET);
  if (!payload || payload.role !== 'admin') {
    return c.json(
      { error: 'Sesión de administración inválida o expirada. Volvé a ingresar con tu clave.' },
      401
    );
  }
  await next();
}

async function requireStudent(c, next) {
  const auth = c.req.header('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const payload = await verifyToken(token, c.env.LORIEN_TOKEN_SECRET);
  if (!payload || payload.role !== 'student' || !payload.email) {
    return c.json(
      { error: 'Tu sesión expiró. Ingresá nuevamente con tu usuario y contraseña.' },
      401
    );
  }
  c.set('student', {
    email: payload.email,
    fullName: payload.fullName,
    phone: payload.phone || '',
  });
  await next();
}

// ==================== PUBLIC ROUTES ====================

app.get('/', (c) =>
  c.json({
    status: 'ok',
    service: 'Lörien Cerámica API (Cloudflare Workers + D1)',
    location: 'Capital Federal, Buenos Aires',
    currency: 'ARS',
  })
);

app.get('/api/health', (c) =>
  c.json({
    status: 'ok',
    runtime: 'cloudflare-workers',
    studio: 'Lörien Cerámica',
    location: 'Capital Federal, Buenos Aires',
    currency: 'ARS',
  })
);

// Serve images uploaded via Admin (stored in D1)
app.get('/uploads/:id', async (c) => {
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT mime_type, data_base64 FROM uploaded_images WHERE id = ?')
    .bind(id)
    .first();
  if (!row) return c.text('Not found', 404);
  const binary = atob(row.data_base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Response(bytes, {
    headers: {
      'Content-Type': row.mime_type,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
});

app.get('/api/overview', async (c) => {
  const todayIso = getBuenosAiresTodayIso();
  const [courseStats, seatStats, featuredRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
        SUM(CASE WHEN category = 'taller' AND active = 1 THEN 1 ELSE 0 END) as active_talleres,
        SUM(CASE WHEN category = 'seminario' AND active = 1 THEN 1 ELSE 0 END) as active_seminarios,
        SUM(CASE WHEN category = 'servicio' AND active = 1 THEN 1 ELSE 0 END) as active_servicios
       FROM courses`
    ).first(),
    c.env.DB.prepare(
      `SELECT
        COUNT(*) as upcoming_sessions,
        COALESCE(SUM(CASE WHEN capacity > booked_seats THEN capacity - booked_seats ELSE 0 END), 0) as open_seats
       FROM sessions s
       JOIN courses c ON c.id = s.course_id
       WHERE s.status != 'cancelled' AND c.active = 1 AND s.session_date >= ?`
    )
      .bind(todayIso)
      .first(),
    c.env.DB.prepare('SELECT * FROM courses WHERE active = 1 AND featured = 1 ORDER BY id ASC').all(),
  ]);

  const featuredCourses = await hydrateCourses(c.env.DB, featuredRes.results || []);

  return c.json({
    studio: {
      name: 'Lörien Cerámica',
      location: 'Capital Federal, Buenos Aires',
      neighborhood: 'Palermo · CABA',
      currency: 'ARS',
    },
    stats: {
      activeTalleres: Number(courseStats?.active_talleres || 0),
      activeSeminarios: Number(courseStats?.active_seminarios || 0),
      activeServicios: Number(courseStats?.active_servicios || 0),
      upcomingSessions: Number(seatStats?.upcoming_sessions || 0),
      openSeats: Number(seatStats?.open_seats || 0),
    },
    featuredCourses,
  });
});

app.get('/api/courses', async (c) => {
  const { category, level, technique, search, featured } = c.req.query();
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

  const res = await c.env.DB.prepare(
    `SELECT * FROM courses WHERE ${conditions.join(' AND ')} ORDER BY featured DESC, id ASC`
  )
    .bind(...params)
    .all();

  const courses = await hydrateCourses(c.env.DB, res.results || []);
  return c.json({ courses });
});

app.get('/api/courses/:slugOrId', async (c) => {
  const slugOrId = c.req.param('slugOrId');
  const isNumeric = /^\d+$/.test(slugOrId);
  const row = isNumeric
    ? await c.env.DB.prepare('SELECT * FROM courses WHERE id = ?').bind(Number(slugOrId)).first()
    : await c.env.DB.prepare('SELECT * FROM courses WHERE slug = ?').bind(slugOrId).first();

  if (!row) return c.json({ error: 'Taller o seminario no encontrado.' }, 404);
  const course = await hydrateCourse(c.env.DB, row);
  return c.json({ course });
});

app.get('/api/calendar', async (c) => {
  const { month, category } = c.req.query();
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

  const res = await c.env.DB.prepare(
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
    .bind(...params)
    .all();

  const sessions = (res.results || []).map((r) => ({
    ...r,
    available_seats: Math.max(0, r.capacity - r.booked_seats),
  }));

  return c.json({ sessions });
});

app.post('/api/enrollments', async (c) => {
  const {
    sessionId,
    fullName,
    email,
    phone,
    seats = 1,
    experienceLevel = 'Sin experiencia previa',
    paymentMethod = 'transferencia',
    notes = '',
  } = await readJsonBody(c);

  const numSeats = Math.max(1, Math.min(6, Number(seats) || 1));

  if (!sessionId || !fullName?.trim() || !email?.trim() || !phone?.trim()) {
    return c.json(
      { error: 'Por favor completá todos los campos obligatorios (fecha, nombre, email y teléfono).' },
      400
    );
  }
  if (!['transferencia', 'mercadopago', 'sena_atelier'].includes(paymentMethod)) {
    return c.json({ error: 'Método de pago inválido.' }, 400);
  }

  const session = await c.env.DB.prepare(
    `SELECT s.*, c.title as course_title, c.price_ars, c.category, c.duration_label, c.slug as course_slug
     FROM sessions s
     JOIN courses c ON c.id = s.course_id
     WHERE s.id = ? AND c.active = 1`
  )
    .bind(Number(sessionId))
    .first();

  if (!session || session.status === 'cancelled') {
    return c.json({ error: 'La fecha seleccionada no está disponible.' }, 404);
  }

  // Atomic seat reservation check
  const seatUpdate = await c.env.DB.prepare(
    `UPDATE sessions
     SET booked_seats = booked_seats + ?,
         status = CASE WHEN booked_seats + ? >= capacity THEN 'full' ELSE 'open' END
     WHERE id = ? AND status != 'cancelled' AND (capacity - booked_seats) >= ?`
  )
    .bind(numSeats, numSeats, session.id, numSeats)
    .run();

  if (!seatUpdate.meta || seatUpdate.meta.changes === 0) {
    const fresh = await c.env.DB.prepare('SELECT capacity, booked_seats FROM sessions WHERE id = ?')
      .bind(session.id)
      .first();
    const available = fresh ? Math.max(0, fresh.capacity - fresh.booked_seats) : 0;
    return c.json(
      {
        error:
          available <= 0
            ? 'Esta fecha ya completó todos sus cupos. Elegí otro horario en el calendario.'
            : `Solo quedan ${available} cupo(s) disponibles para esta fecha.`,
      },
      409
    );
  }

  const baseTotal = session.price_ars * numSeats;
  const discountArs = paymentMethod === 'transferencia' ? Math.round(baseTotal * 0.1) : 0;
  const totalArs = baseTotal - discountArs;
  const amountDueNowArs = paymentMethod === 'sena_atelier' ? Math.round(totalArs * 0.5) : totalArs;
  const bookingCode = generateCode('LOR');

  const insertRes = await c.env.DB.prepare(
    `INSERT INTO enrollments (
      booking_code, session_id, course_id, full_name, email, phone, seats,
      experience_level, payment_method, discount_ars, total_ars, amount_due_now_ars,
      payment_status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', ?)`
  )
    .bind(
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
    )
    .run();

  const created = await c.env.DB.prepare(
    `SELECT e.*, s.session_date, s.start_time, s.end_time, s.location, s.schedule_note,
            c.title as course_title, c.category as course_category, c.duration_label
     FROM enrollments e
     JOIN sessions s ON s.id = e.session_id
     JOIN courses c ON c.id = e.course_id
     WHERE e.id = ?`
  )
    .bind(insertRes.meta.last_row_id)
    .first();

  return c.json(
    {
      message: '¡Tu inscripción en Lörien Cerámica fue registrada con éxito!',
      enrollment: created,
    },
    201
  );
});

app.get('/api/enrollments/lookup', async (c) => {
  const query = String(c.req.query('query') || '').trim();
  if (!query) {
    return c.json({ error: 'Ingresá tu código de reserva (ej. LOR-2026-XXXX) o tu email.' }, 400);
  }

  const res = await c.env.DB.prepare(
    `SELECT e.*, s.session_date, s.start_time, s.end_time, s.location, s.schedule_note,
            c.title as course_title, c.category as course_category, c.duration_label, c.image_url
     FROM enrollments e
     JOIN sessions s ON s.id = e.session_id
     JOIN courses c ON c.id = e.course_id
     WHERE UPPER(e.booking_code) = UPPER(?) OR LOWER(e.email) = LOWER(?)
     ORDER BY e.created_at DESC`
  )
    .bind(query, query)
    .all();

  return c.json({ enrollments: res.results || [] });
});

app.post('/api/enrollments/:bookingCode/cancel', async (c) => {
  const bookingCode = c.req.param('bookingCode');
  const enrollment = await c.env.DB.prepare(
    'SELECT * FROM enrollments WHERE UPPER(booking_code) = UPPER(?)'
  )
    .bind(bookingCode)
    .first();

  if (!enrollment) {
    return c.json({ error: 'No encontramos ninguna inscripción con ese código.' }, 404);
  }
  if (enrollment.payment_status === 'cancelado') {
    return c.json({ error: 'Esta inscripción ya fue cancelada anteriormente.' }, 400);
  }

  const session = await c.env.DB.prepare('SELECT * FROM sessions WHERE id = ?')
    .bind(enrollment.session_id)
    .first();

  const stmts = [
    c.env.DB.prepare("UPDATE enrollments SET payment_status = 'cancelado' WHERE id = ?").bind(
      enrollment.id
    ),
  ];

  if (session) {
    const updatedBooked = Math.max(0, session.booked_seats - enrollment.seats);
    const nextStatus =
      session.status === 'cancelled'
        ? 'cancelled'
        : updatedBooked >= session.capacity
        ? 'full'
        : 'open';
    stmts.push(
      c.env.DB.prepare('UPDATE sessions SET booked_seats = ?, status = ? WHERE id = ?').bind(
        updatedBooked,
        nextStatus,
        session.id
      )
    );
  }

  await c.env.DB.batch(stmts);
  return c.json({ message: 'Tu inscripción fue cancelada y los cupos fueron liberados.' });
});

// Celebrations pricing & request creation
app.get('/api/celebrations/pricing', async (c) => {
  const cfg = await getCelebrationConfigFromDb(c.env.DB, true);
  return c.json(cfg);
});

app.post('/api/celebrations', async (c) => {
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
  } = await readJsonBody(c);

  if (
    !eventTypeId ||
    !preferredDate ||
    !contactName?.trim() ||
    !contactEmail?.trim() ||
    !contactPhone?.trim()
  ) {
    return c.json(
      { error: 'Completá fecha tentativa, nombre, email y WhatsApp para enviar tu solicitud.' },
      400
    );
  }

  const scheduleCheck = validateCelebrationDateTime(preferredDate, preferredTime);
  if (!scheduleCheck.ok) {
    return c.json({ error: scheduleCheck.error, code: scheduleCheck.code }, 400);
  }

  const cfg = await getCelebrationConfigFromDb(c.env.DB, true);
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

  const insertRes = await c.env.DB.prepare(
    `INSERT INTO celebration_requests (
      request_code, event_type, event_title, preferred_date, preferred_time,
      guests_count, duration_hours, experience_package, addons_json,
      estimated_total_ars, price_per_person_ars, contact_name, contact_email,
      contact_phone, company_or_group, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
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
    )
    .run();

  const created = await c.env.DB.prepare('SELECT * FROM celebration_requests WHERE id = ?')
    .bind(insertRes.meta.last_row_id)
    .first();

  return c.json(
    {
      message: '¡Recibimos tu solicitud de celebración especial! Te contactaremos en menos de 24 hs.',
      request: {
        ...created,
        addons: JSON.parse(created.addons_json || '[]'),
      },
      quote,
    },
    201
  );
});

app.post('/api/newsletter', async (c) => {
  const { email } = await readJsonBody(c);
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || !clean.includes('@')) {
    return c.json({ error: 'Ingresá un correo electrónico válido.' }, 400);
  }
  await c.env.DB.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)')
    .bind(clean)
    .run();
  return c.json({ message: '¡Gracias por sumarte a la comunidad de Lörien Cerámica!' }, 201);
});

// ==================== STUDENT PORTAL (PAID ONLY) ====================

app.post('/api/student/register', async (c) => {
  const { email, bookingCode, password } = await readJsonBody(c);
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanCode = String(bookingCode || '').trim().toUpperCase();

  if (!cleanEmail || !cleanCode || !password) {
    return c.json({ error: 'Completá tu email, código de reserva y contraseña.' }, 400);
  }
  if (String(password).length < 6) {
    return c.json({ error: 'La contraseña debe tener al menos 6 caracteres.' }, 400);
  }

  const enrollment = await c.env.DB.prepare(
    `SELECT * FROM enrollments
     WHERE LOWER(email) = LOWER(?) AND UPPER(booking_code) = UPPER(?)`
  )
    .bind(cleanEmail, cleanCode)
    .first();

  if (!enrollment) {
    return c.json(
      { error: 'No encontramos una inscripción que coincida con ese email y código de reserva.' },
      404
    );
  }

  if (enrollment.payment_status !== 'pagado') {
    return c.json(
      {
        error:
          'El acceso al Portal de Alumnas se habilita únicamente cuando tu inscripción figura como PAGADA. Apenas acreditemos tu pago podrás activar tu cuenta.',
      },
      403
    );
  }

  const existing = await c.env.DB.prepare(
    'SELECT id FROM student_accounts WHERE LOWER(email) = LOWER(?)'
  )
    .bind(cleanEmail)
    .first();
  if (existing) {
    return c.json(
      { error: 'Ya tenés una cuenta activada con este email. Ingresá desde "Iniciar Sesión".' },
      409
    );
  }

  const hashed = await hashPassword(password);
  await c.env.DB.prepare(
    'INSERT INTO student_accounts (email, full_name, phone, password_hash) VALUES (?, ?, ?, ?)'
  )
    .bind(cleanEmail, enrollment.full_name, enrollment.phone, hashed)
    .run();

  await syncStudentAttendancesForEmail(c.env.DB, cleanEmail);

  const student = { email: cleanEmail, fullName: enrollment.full_name, phone: enrollment.phone };
  const token = await signToken({ role: 'student', ...student }, c.env.LORIEN_TOKEN_SECRET);

  return c.json(
    {
      message: '¡Cuenta activada con éxito! Ya podés confirmar asistencia y gestionar tus turnos.',
      token,
      student,
    },
    201
  );
});

app.post('/api/student/login', async (c) => {
  const { email, password } = await readJsonBody(c);
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    return c.json({ error: 'Ingresá tu email y contraseña.' }, 400);
  }

  const account = await c.env.DB.prepare(
    'SELECT * FROM student_accounts WHERE LOWER(email) = LOWER(?)'
  )
    .bind(cleanEmail)
    .first();

  if (!account || !(await verifyPassword(password, account.password_hash))) {
    return c.json({ error: 'Usuario o contraseña incorrectos.' }, 401);
  }

  const paidCheck = await c.env.DB.prepare(
    "SELECT COUNT(*) as count FROM enrollments WHERE LOWER(email) = LOWER(?) AND payment_status = 'pagado'"
  )
    .bind(cleanEmail)
    .first();

  if (!paidCheck || Number(paidCheck.count) === 0) {
    return c.json(
      {
        error:
          'No tenés inscripciones pagadas activas en este momento. El portal de asistencia está reservado para alumnas con inscripción abonada.',
      },
      403
    );
  }

  await syncStudentAttendancesForEmail(c.env.DB, cleanEmail);

  const student = { email: account.email, fullName: account.full_name, phone: account.phone };
  const token = await signToken({ role: 'student', ...student }, c.env.LORIEN_TOKEN_SECRET);

  return c.json({ token, student });
});

app.get('/api/student/me', requireStudent, async (c) => {
  const student = c.get('student');
  await syncStudentAttendancesForEmail(c.env.DB, student.email);

  const [enrRes, attRes] = await Promise.all([
    c.env.DB.prepare(
      `SELECT e.*, s.session_date, s.start_time, s.end_time, s.location,
              c.title as course_title, c.category as course_category, c.duration_label, c.technique, c.instructor
       FROM enrollments e
       JOIN sessions s ON s.id = e.session_id
       JOIN courses c ON c.id = e.course_id
       WHERE LOWER(e.email) = LOWER(?) AND e.payment_status = 'pagado'
       ORDER BY e.created_at DESC`
    )
      .bind(student.email)
      .all(),
    c.env.DB.prepare(
      `SELECT a.*, c.title as course_title, c.category as course_category, c.technique, c.instructor,
              e.booking_code, s.location
       FROM class_attendances a
       JOIN courses c ON c.id = a.course_id
       JOIN enrollments e ON e.id = a.enrollment_id
       JOIN sessions s ON s.id = a.session_id
       WHERE LOWER(a.student_email) = LOWER(?) AND e.payment_status = 'pagado'
       ORDER BY a.scheduled_date ASC, a.start_time ASC, a.class_number ASC`
    )
      .bind(student.email)
      .all(),
  ]);

  const nowMs = Date.now();
  return c.json({
    student,
    policy: {
      cancelWindowHours: CANCEL_WINDOW_HOURS,
      description:
        'Podés cancelar tu asistencia hasta 3 horas antes del inicio del turno para reprogramar tu clase sin perderla. Si cancelás con menos de 3 horas de anticipación o no asistís, la clase se considera perdida.',
    },
    enrollments: enrRes.results || [],
    attendances: (attRes.results || []).map((r) => decorateAttendance(r, nowMs)),
  });
});

app.post('/api/student/attendances/:id/confirm', requireStudent, async (c) => {
  const student = c.get('student');
  const attendanceId = Number(c.req.param('id'));
  const row = await c.env.DB.prepare(
    'SELECT * FROM class_attendances WHERE id = ? AND LOWER(student_email) = LOWER(?)'
  )
    .bind(attendanceId, student.email)
    .first();

  if (!row) return c.json({ error: 'Turno no encontrado en tu cuenta.' }, 404);
  if (row.status !== 'pendiente') {
    return c.json({ error: 'Este turno ya fue gestionado anteriormente.' }, 400);
  }

  const hoursUntil = computeHoursUntilClass(row.scheduled_date, row.start_time);
  if (hoursUntil <= 0) {
    await c.env.DB.prepare(
      "UPDATE class_attendances SET status = 'perdida', notes = 'Turno vencido' WHERE id = ?"
    )
      .bind(row.id)
      .run();
    return c.json(
      { error: 'Este turno ya comenzó o finalizó y figura como clase perdida.' },
      400
    );
  }

  await c.env.DB.prepare(
    "UPDATE class_attendances SET status = 'confirmada', confirmed_at = datetime('now') WHERE id = ?"
  )
    .bind(row.id)
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM class_attendances WHERE id = ?')
    .bind(row.id)
    .first();
  return c.json({
    message: '¡Asistencia confirmada! Te esperamos en el atelier con tu lugar preparado.',
    attendance: decorateAttendance(updated),
  });
});

app.post('/api/student/attendances/:id/cancel', requireStudent, async (c) => {
  const student = c.get('student');
  const attendanceId = Number(c.req.param('id'));
  const row = await c.env.DB.prepare(
    'SELECT * FROM class_attendances WHERE id = ? AND LOWER(student_email) = LOWER(?)'
  )
    .bind(attendanceId, student.email)
    .first();

  if (!row) return c.json({ error: 'Turno no encontrado en tu cuenta.' }, 404);
  if (!['pendiente', 'confirmada'].includes(row.status)) {
    return c.json({ error: 'Este turno ya no puede cancelarse.' }, 400);
  }

  const hoursUntil = computeHoursUntilClass(row.scheduled_date, row.start_time);
  if (hoursUntil <= 0) {
    await c.env.DB.prepare(
      "UPDATE class_attendances SET status = 'perdida', cancelled_at = datetime('now'), notes = 'Turno ya iniciado' WHERE id = ?"
    )
      .bind(row.id)
      .run();
    return c.json(
      {
        outcome: 'perdida',
        error: 'El turno ya comenzó. La clase se considera perdida y no puede reprogramarse.',
      },
      400
    );
  }

  if (hoursUntil >= CANCEL_WINDOW_HOURS) {
    await c.env.DB.prepare(
      "UPDATE class_attendances SET status = 'cancelada_reprogramable', cancelled_at = datetime('now'), notes = 'Cancelada con más de 3 hs de anticipación — Habilitada para reprogramar' WHERE id = ?"
    )
      .bind(row.id)
      .run();
    const updated = await c.env.DB.prepare('SELECT * FROM class_attendances WHERE id = ?')
      .bind(row.id)
      .first();
    return c.json({
      outcome: 'reprogramable',
      message:
        'Cancelaste dentro del plazo (con más de 3 horas de anticipación). ¡Ya podés elegir un nuevo turno para reprogramar tu clase!',
      attendance: decorateAttendance(updated),
    });
  }

  await c.env.DB.prepare(
    "UPDATE class_attendances SET status = 'perdida', cancelled_at = datetime('now'), notes = 'Cancelada con menos de 3 hs de anticipación — Clase perdida según reglamento' WHERE id = ?"
  )
    .bind(row.id)
    .run();
  const updated = await c.env.DB.prepare('SELECT * FROM class_attendances WHERE id = ?')
    .bind(row.id)
    .first();
  return c.json({
    outcome: 'perdida',
    message:
      'Tu cancelación se registró con menos de 3 horas de anticipación. Según la política de Lörien Cerámica, la clase se considera perdida y no podrá reprogramarse.',
    attendance: decorateAttendance(updated),
  });
});

app.get('/api/student/attendances/:id/reschedule-options', requireStudent, async (c) => {
  const student = c.get('student');
  const attendanceId = Number(c.req.param('id'));
  const att = await c.env.DB.prepare(
    'SELECT * FROM class_attendances WHERE id = ? AND LOWER(student_email) = LOWER(?)'
  )
    .bind(attendanceId, student.email)
    .first();

  if (!att) return c.json({ error: 'Turno no encontrado.' }, 404);
  if (att.status !== 'cancelada_reprogramable') {
    return c.json({ error: 'Esta clase no está habilitada para reprogramación.' }, 400);
  }

  const nowMs = Date.now();
  const res = await c.env.DB.prepare(
    `SELECT s.*, c.title as course_title, c.category as course_category, c.technique, c.instructor
     FROM sessions s
     JOIN courses c ON c.id = s.course_id
     WHERE s.status != 'cancelled' AND c.active = 1 AND s.capacity > s.booked_seats
     ORDER BY (CASE WHEN s.course_id = ? THEN 0 ELSE 1 END) ASC, s.session_date ASC, s.start_time ASC`
  )
    .bind(att.course_id)
    .all();

  const options = (res.results || [])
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

  return c.json({ options });
});

app.post('/api/student/attendances/:id/reschedule', requireStudent, async (c) => {
  const student = c.get('student');
  const attendanceId = Number(c.req.param('id'));
  const { targetSessionId } = await readJsonBody(c);

  if (!targetSessionId) {
    return c.json({ error: 'Elegí un turno disponible para reprogramar.' }, 400);
  }

  const att = await c.env.DB.prepare(
    'SELECT * FROM class_attendances WHERE id = ? AND LOWER(student_email) = LOWER(?)'
  )
    .bind(attendanceId, student.email)
    .first();

  if (!att) return c.json({ error: 'Clase no encontrada.' }, 404);
  if (att.status !== 'cancelada_reprogramable') {
    return c.json(
      { error: 'Solo podés reprogramar clases canceladas con al menos 3 horas de anticipación.' },
      400
    );
  }

  const target = await c.env.DB.prepare(
    `SELECT s.*, c.title as course_title FROM sessions s
     JOIN courses c ON c.id = s.course_id
     WHERE s.id = ? AND s.status != 'cancelled' AND c.active = 1`
  )
    .bind(Number(targetSessionId))
    .first();

  if (!target || target.capacity - target.booked_seats <= 0) {
    return c.json({ error: 'El turno elegido ya no tiene lugares disponibles.' }, 409);
  }
  if (computeHoursUntilClass(target.session_date, target.start_time) < CANCEL_WINDOW_HOURS) {
    return c.json({ error: 'Elegí un turno con al menos 3 horas de anticipación.' }, 400);
  }

  const batchRes = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE class_attendances SET status = 'reprogramada', notes = ? WHERE id = ?").bind(
      `Reprogramada al ${target.session_date} ${target.start_time} hs`,
      att.id
    ),
    c.env.DB.prepare(
      `INSERT INTO class_attendances (
        enrollment_id, student_email, course_id, session_id, class_number,
        scheduled_date, start_time, end_time, status, confirmed_at, rescheduled_from_id, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmada', datetime('now'), ?, ?)`
    ).bind(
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
    ),
  ]);

  const createdId = batchRes[1].meta.last_row_id;
  const created = await c.env.DB.prepare('SELECT * FROM class_attendances WHERE id = ?')
    .bind(createdId)
    .first();

  return c.json(
    {
      message: '¡Turno reprogramado y confirmado! Te esperamos en tu nueva fecha.',
      attendance: decorateAttendance(created),
    },
    201
  );
});

// ==================== ADMIN ROUTES ====================

const MAX_ADMIN_LOGIN_ATTEMPTS = 5;
const ADMIN_LOCKOUT_MS = 15 * 60 * 1000;

function getClientKey(c) {
  const cfIp = c.req.header('CF-Connecting-IP');
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const xff = c.req.header('X-Forwarded-For');
  if (xff && xff.trim()) return xff.split(',')[0].trim();
  return 'unknown';
}

app.post('/api/admin/login', async (c) => {
  const expected = c.env.ADMIN_PASSWORD;
  if (!expected || !String(expected).trim()) {
    return c.json(
      { error: 'El acceso de administración no está configurado en el servidor (falta el secret ADMIN_PASSWORD).' },
      503
    );
  }

  const clientKey = getClientKey(c);
  const nowMs = Date.now();

  const attemptRow = await c.env.DB.prepare(
    'SELECT failed_attempts, locked_until_ms FROM admin_login_attempts WHERE client_key = ?'
  )
    .bind(clientKey)
    .first();

  if (attemptRow && Number(attemptRow.locked_until_ms) > nowMs) {
    const remainingMin = Math.max(1, Math.ceil((Number(attemptRow.locked_until_ms) - nowMs) / 60000));
    return c.json(
      {
        error: `Demasiados intentos fallidos. Tu acceso está bloqueado temporalmente (intentá nuevamente en ${remainingMin} min).`,
        lockedUntilMs: Number(attemptRow.locked_until_ms),
      },
      429
    );
  }

  const { password } = await readJsonBody(c);
  const isValid = typeof password === 'string' && constantTimeStringEqual(password, String(expected));

  if (!isValid) {
    const prevAttempts =
      attemptRow && Number(attemptRow.locked_until_ms) <= nowMs && Number(attemptRow.locked_until_ms) > 0
        ? 0
        : Number(attemptRow?.failed_attempts || 0);
    const nextAttempts = prevAttempts + 1;
    const isNowLocked = nextAttempts >= MAX_ADMIN_LOGIN_ATTEMPTS;
    const lockedUntilMs = isNowLocked ? nowMs + ADMIN_LOCKOUT_MS : 0;

    await c.env.DB.prepare(
      `INSERT INTO admin_login_attempts (client_key, failed_attempts, locked_until_ms, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(client_key) DO UPDATE SET
         failed_attempts = excluded.failed_attempts,
         locked_until_ms = excluded.locked_until_ms,
         updated_at = datetime('now')`
    )
      .bind(clientKey, nextAttempts, lockedUntilMs)
      .run();

    if (isNowLocked) {
      return c.json(
        {
          error: 'Demasiados intentos fallidos (5/5). Tu acceso quedó bloqueado durante 15 minutos.',
          lockedUntilMs,
        },
        429
      );
    }

    const remaining = MAX_ADMIN_LOGIN_ATTEMPTS - nextAttempts;
    return c.json(
      {
        error: `Clave incorrecta. Te ${remaining === 1 ? 'queda 1 intento' : `quedan ${remaining} intentos`} antes del bloqueo de 15 minutos.`,
      },
      401
    );
  }

  // Successful login -> reset attempt counter
  if (attemptRow) {
    await c.env.DB.prepare('DELETE FROM admin_login_attempts WHERE client_key = ?')
      .bind(clientKey)
      .run();
  }

  const token = await signToken(
    { role: 'admin', studio: 'Lörien Cerámica' },
    c.env.LORIEN_TOKEN_SECRET
  );
  return c.json({ token, studio: 'Lörien Cerámica' });
});

app.get('/api/admin/dashboard', requireAdmin, async (c) => {
  const [enrollmentsSummary, capacitySummary, celebrationsSummary] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
        COUNT(*) as total_enrollments,
        COALESCE(SUM(CASE WHEN payment_status != 'cancelado' THEN seats ELSE 0 END), 0) as active_seats,
        COALESCE(SUM(CASE WHEN payment_status IN ('pagado', 'senado', 'pendiente') THEN total_ars ELSE 0 END), 0) as projected_revenue_ars,
        COALESCE(SUM(CASE WHEN payment_status = 'pagado' THEN total_ars WHEN payment_status = 'senado' THEN amount_due_now_ars ELSE 0 END), 0) as collected_revenue_ars
       FROM enrollments`
    ).first(),
    c.env.DB.prepare(
      `SELECT
        COALESCE(SUM(capacity), 0) as total_capacity,
        COALESCE(SUM(booked_seats), 0) as total_booked
       FROM sessions WHERE status != 'cancelled'`
    ).first(),
    c.env.DB.prepare(
      `SELECT
        COUNT(*) as total_requests,
        COALESCE(SUM(CASE WHEN status = 'nueva' THEN 1 ELSE 0 END), 0) as pending_requests,
        COALESCE(SUM(CASE WHEN status = 'confirmada' THEN 1 ELSE 0 END), 0) as confirmed_requests,
        COALESCE(SUM(CASE WHEN status != 'rechazada' THEN estimated_total_ars ELSE 0 END), 0) as celebrations_pipeline_ars
       FROM celebration_requests`
    ).first(),
  ]);

  const totalCap = Number(capacitySummary?.total_capacity || 0);
  const totalBooked = Number(capacitySummary?.total_booked || 0);
  const occupancyPct = totalCap > 0 ? Math.round((totalBooked / totalCap) * 100) : 0;

  return c.json({
    kpis: {
      totalEnrollments: Number(enrollmentsSummary?.total_enrollments || 0),
      activeSeats: Number(enrollmentsSummary?.active_seats || 0),
      projectedRevenueArs: Number(enrollmentsSummary?.projected_revenue_ars || 0),
      collectedRevenueArs: Number(enrollmentsSummary?.collected_revenue_ars || 0),
      occupancyPct,
      totalCelebrationRequests: Number(celebrationsSummary?.total_requests || 0),
      pendingCelebrationRequests: Number(celebrationsSummary?.pending_requests || 0),
      confirmedCelebrationRequests: Number(celebrationsSummary?.confirmed_requests || 0),
      celebrationsPipelineArs: Number(celebrationsSummary?.celebrations_pipeline_ars || 0),
    },
  });
});

// Image upload stored in D1 (no filesystem required!)
app.post('/api/admin/upload', requireAdmin, async (c) => {
  const { dataUrl } = await readJsonBody(c);
  if (!dataUrl || typeof dataUrl !== 'string') {
    return c.json({ error: 'No se recibió ninguna imagen.' }, 400);
  }
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return c.json({ error: 'Formato inválido. Usá archivos JPG, PNG o WebP.' }, 400);
  }
  const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const b64 = match[2];
  // ~1.4MB base64 limit to stay comfortably inside D1 row limits
  if (b64.length > 1_900_000) {
    return c.json(
      { error: 'La imagen es demasiado pesada para Cloudflare D1 (máx. ~1.4 MB). Comprimila o pegá una URL.' },
      400
    );
  }
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const id = `${Date.now()}-${randomHex(6)}.${ext}`;
  await c.env.DB.prepare(
    'INSERT INTO uploaded_images (id, mime_type, data_base64) VALUES (?, ?, ?)'
  )
    .bind(id, mime, b64)
    .run();

  const origin = new URL(c.req.url).origin;
  return c.json({ url: `${origin}/uploads/${id}` }, 201);
});

app.get('/api/admin/courses', requireAdmin, async (c) => {
  const res = await c.env.DB.prepare('SELECT * FROM courses ORDER BY id DESC').all();
  const courses = await hydrateCourses(c.env.DB, res.results || []);
  return c.json({ courses });
});

app.post('/api/admin/courses', requireAdmin, async (c) => {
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
  } = await readJsonBody(c);

  if (!title?.trim() || !shortDescription?.trim() || priceArs === undefined || !durationLabel?.trim()) {
    return c.json({ error: 'Completá título, resumen, precio en ARS y duración.' }, 400);
  }

  const validCategory = ['taller', 'seminario', 'servicio'].includes(category) ? category : 'taller';
  const slug = makeSlug(title, 'propuesta');

  const result = await c.env.DB.prepare(
    `INSERT INTO courses (
      slug, title, category, technique, level, short_description, description,
      price_ars, duration_label, instructor, instructor_role, image_url, includes_json, featured
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      slug,
      title.trim(),
      validCategory,
      String(technique).trim(),
      String(level).trim(),
      shortDescription.trim(),
      (description || shortDescription).trim(),
      Math.max(0, Math.round(Number(priceArs) || 0)),
      durationLabel.trim(),
      String(instructor).trim(),
      String(instructorRole).trim(),
      String(imageUrl).trim() || '/images/workshop-handbuilding.jpg',
      JSON.stringify(Array.isArray(includes) ? includes : []),
      featured ? 1 : 0
    )
    .run();

  const created = await c.env.DB.prepare('SELECT * FROM courses WHERE id = ?')
    .bind(result.meta.last_row_id)
    .first();
  return c.json({ course: await hydrateCourse(c.env.DB, created) }, 201);
});

app.patch('/api/admin/courses/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM courses WHERE id = ?').bind(id).first();
  if (!existing) return c.json({ error: 'Propuesta no encontrada.' }, 404);

  const body = await readJsonBody(c);
  if (Object.keys(body).length === 0) {
    return c.json({ error: 'No se recibieron campos para actualizar.' }, 400);
  }

  const nextCategory =
    body.category !== undefined && ['taller', 'seminario', 'servicio'].includes(body.category)
      ? body.category
      : existing.category;

  await c.env.DB.prepare(
    `UPDATE courses
     SET title = ?, category = ?, technique = ?, level = ?, price_ars = ?, active = ?, featured = ?,
         duration_label = ?, short_description = ?, description = ?, instructor = ?, instructor_role = ?,
         image_url = ?, includes_json = ?
     WHERE id = ?`
  )
    .bind(
      body.title !== undefined ? String(body.title).trim() : existing.title,
      nextCategory,
      body.technique !== undefined ? String(body.technique).trim() : existing.technique,
      body.level !== undefined ? String(body.level).trim() : existing.level,
      body.priceArs !== undefined ? Math.max(0, Math.round(Number(body.priceArs))) : existing.price_ars,
      body.active !== undefined ? (body.active ? 1 : 0) : existing.active,
      body.featured !== undefined ? (body.featured ? 1 : 0) : existing.featured,
      body.durationLabel !== undefined ? String(body.durationLabel).trim() : existing.duration_label,
      body.shortDescription !== undefined
        ? String(body.shortDescription).trim()
        : existing.short_description,
      body.description !== undefined ? String(body.description).trim() : existing.description,
      body.instructor !== undefined ? String(body.instructor).trim() : existing.instructor,
      body.instructorRole !== undefined
        ? String(body.instructorRole).trim()
        : existing.instructor_role,
      body.imageUrl !== undefined ? String(body.imageUrl).trim() : existing.image_url,
      body.includes !== undefined
        ? JSON.stringify(Array.isArray(body.includes) ? body.includes : [])
        : existing.includes_json,
      id
    )
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM courses WHERE id = ?').bind(id).first();
  return c.json({ course: await hydrateCourse(c.env.DB, updated) });
});

app.delete('/api/admin/courses/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT id, title FROM courses WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Propuesta no encontrada.' }, 404);
  await c.env.DB.prepare('DELETE FROM courses WHERE id = ?').bind(id).run();
  return c.json({ message: `"${existing.title}" fue eliminado correctamente.` });
});

app.post('/api/admin/courses/:id/sessions', requireAdmin, async (c) => {
  const courseId = Number(c.req.param('id'));
  const course = await c.env.DB.prepare('SELECT id FROM courses WHERE id = ?')
    .bind(courseId)
    .first();
  if (!course) return c.json({ error: 'Curso no encontrado.' }, 404);

  const {
    sessionDate,
    startTime = '18:30',
    endTime = '21:00',
    scheduleNote = '',
    capacity = 10,
  } = await readJsonBody(c);
  if (!sessionDate) {
    return c.json({ error: 'Indicá una fecha para la nueva sesión.' }, 400);
  }

  const result = await c.env.DB.prepare(
    `INSERT INTO sessions (course_id, session_date, start_time, end_time, schedule_note, capacity, booked_seats, status)
     VALUES (?, ?, ?, ?, ?, ?, 0, 'open')`
  )
    .bind(
      courseId,
      sessionDate,
      startTime,
      endTime,
      String(scheduleNote).trim(),
      Math.max(1, Math.round(Number(capacity) || 10))
    )
    .run();

  const session = await c.env.DB.prepare('SELECT * FROM sessions WHERE id = ?')
    .bind(result.meta.last_row_id)
    .first();
  return c.json({ session: { ...session, available_seats: session.capacity } }, 201);
});

app.patch('/api/admin/sessions/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM sessions WHERE id = ?').bind(id).first();
  if (!existing) return c.json({ error: 'Fecha / turno no encontrado.' }, 404);

  const body = await readJsonBody(c);
  if (Object.keys(body).length === 0) {
    return c.json({ error: 'No se recibieron datos de fecha para actualizar.' }, 400);
  }

  const nextCap =
    body.capacity !== undefined ? Math.max(1, Math.round(Number(body.capacity))) : existing.capacity;
  const nextStatus =
    body.status && ['open', 'full', 'cancelled'].includes(body.status)
      ? body.status
      : existing.booked_seats >= nextCap
      ? 'full'
      : 'open';

  await c.env.DB.prepare(
    `UPDATE sessions
     SET session_date = ?, start_time = ?, end_time = ?, schedule_note = ?, capacity = ?, status = ?
     WHERE id = ?`
  )
    .bind(
      body.sessionDate !== undefined ? String(body.sessionDate) : existing.session_date,
      body.startTime !== undefined ? String(body.startTime) : existing.start_time,
      body.endTime !== undefined ? String(body.endTime) : existing.end_time,
      body.scheduleNote !== undefined ? String(body.scheduleNote).trim() : existing.schedule_note,
      nextCap,
      nextStatus,
      id
    )
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM sessions WHERE id = ?').bind(id).first();
  return c.json({
    session: { ...updated, available_seats: Math.max(0, updated.capacity - updated.booked_seats) },
  });
});

app.delete('/api/admin/sessions/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT id FROM sessions WHERE id = ?').bind(id).first();
  if (!existing) return c.json({ error: 'Fecha / turno no encontrado.' }, 404);
  await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
  return c.json({ message: 'Fecha eliminada del calendario.' });
});

app.get('/api/admin/enrollments', requireAdmin, async (c) => {
  const res = await c.env.DB.prepare(
    `SELECT e.*, s.session_date, s.start_time, s.end_time, c.title as course_title, c.category as course_category
     FROM enrollments e
     JOIN sessions s ON s.id = e.session_id
     JOIN courses c ON c.id = e.course_id
     ORDER BY e.created_at DESC`
  ).all();
  return c.json({ enrollments: res.results || [] });
});

app.patch('/api/admin/enrollments/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const { paymentStatus } = await readJsonBody(c);
  if (!['pendiente', 'senado', 'pagado', 'cancelado'].includes(paymentStatus)) {
    return c.json({ error: 'Estado de pago inválido.' }, 400);
  }

  const enrollment = await c.env.DB.prepare('SELECT * FROM enrollments WHERE id = ?')
    .bind(id)
    .first();
  if (!enrollment) return c.json({ error: 'Inscripción no encontrada.' }, 404);

  const session = await c.env.DB.prepare('SELECT * FROM sessions WHERE id = ?')
    .bind(enrollment.session_id)
    .first();
  const wasCancelled = enrollment.payment_status === 'cancelado';
  const becomingCancelled = paymentStatus === 'cancelado';

  const stmts = [];
  if (!wasCancelled && becomingCancelled && session) {
    const nextBooked = Math.max(0, session.booked_seats - enrollment.seats);
    stmts.push(
      c.env.DB.prepare('UPDATE sessions SET booked_seats = ?, status = ? WHERE id = ?').bind(
        nextBooked,
        nextBooked >= session.capacity ? 'full' : 'open',
        session.id
      )
    );
  } else if (wasCancelled && !becomingCancelled && session) {
    if (session.capacity - session.booked_seats < enrollment.seats) {
      return c.json({ error: 'No hay cupos suficientes para reactivar esta inscripción.' }, 409);
    }
    const nextBooked = session.booked_seats + enrollment.seats;
    stmts.push(
      c.env.DB.prepare('UPDATE sessions SET booked_seats = ?, status = ? WHERE id = ?').bind(
        nextBooked,
        nextBooked >= session.capacity ? 'full' : 'open',
        session.id
      )
    );
  }

  stmts.push(
    c.env.DB.prepare('UPDATE enrollments SET payment_status = ? WHERE id = ?').bind(
      paymentStatus,
      id
    )
  );
  await c.env.DB.batch(stmts);

  if (paymentStatus === 'pagado') {
    await ensureAttendancesForPaidEnrollment(c.env.DB, id);
  }

  const updated = await c.env.DB.prepare(
    `SELECT e.*, s.session_date, s.start_time, s.end_time, c.title as course_title, c.category as course_category
     FROM enrollments e
     JOIN sessions s ON s.id = e.session_id
     JOIN courses c ON c.id = e.course_id
     WHERE e.id = ?`
  )
    .bind(id)
    .first();
  return c.json({ enrollment: updated });
});

app.delete('/api/admin/enrollments/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const enrollment = await c.env.DB.prepare('SELECT * FROM enrollments WHERE id = ?')
    .bind(id)
    .first();
  if (!enrollment) {
    return c.json({ error: 'Inscripción no encontrada.' }, 404);
  }

  const stmts = [];

  if (enrollment.payment_status !== 'cancelado') {
    const session = await c.env.DB.prepare('SELECT * FROM sessions WHERE id = ?')
      .bind(enrollment.session_id)
      .first();
    if (session) {
      const nextBooked = Math.max(0, Number(session.booked_seats) - Number(enrollment.seats || 1));
      const nextStatus =
        session.status === 'cancelled'
          ? 'cancelled'
          : nextBooked >= session.capacity
          ? 'full'
          : 'open';
      stmts.push(
        c.env.DB.prepare('UPDATE sessions SET booked_seats = ?, status = ? WHERE id = ?').bind(
          nextBooked,
          nextStatus,
          session.id
        )
      );
    }
  }

  stmts.push(
    c.env.DB.prepare('DELETE FROM class_attendances WHERE enrollment_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM enrollments WHERE id = ?').bind(id)
  );

  await c.env.DB.batch(stmts);
  return c.json({
    message: `La inscripción de ${enrollment.full_name} fue eliminada correctamente.`,
  });
});

app.get('/api/admin/attendances', requireAdmin, async (c) => {
  const res = await c.env.DB.prepare(
    `SELECT a.*, e.full_name as student_name, e.booking_code, e.phone as student_phone,
            c.title as course_title, c.category as course_category
     FROM class_attendances a
     JOIN enrollments e ON e.id = a.enrollment_id
     JOIN courses c ON c.id = a.course_id
     ORDER BY a.scheduled_date ASC, a.start_time ASC`
  ).all();
  return c.json({ attendances: (res.results || []).map((r) => decorateAttendance(r)) });
});

// Admin CRUD Celebration Packages
app.get('/api/admin/celebration-packages', requireAdmin, async (c) => {
  const res = await c.env.DB.prepare(
    'SELECT * FROM celebration_packages ORDER BY sort_order ASC, id DESC'
  ).all();
  return c.json({ packages: (res.results || []).map(hydrateCelebrationPackage) });
});

app.post('/api/admin/celebration-packages', requireAdmin, async (c) => {
  const {
    label,
    tagline,
    description = '',
    basePricePerPersonArs,
    imageUrl = '/images/celebration-event.jpg',
    availableDatesNote = 'Viernes, Sábados y Domingos · A coordinar',
    active = true,
  } = await readJsonBody(c);

  if (!label?.trim() || !tagline?.trim() || basePricePerPersonArs === undefined) {
    return c.json(
      { error: 'Completá nombre, descripción corta y precio base ARS por persona.' },
      400
    );
  }

  const slug = makeSlug(label, 'celebracion');
  const result = await c.env.DB.prepare(
    `INSERT INTO celebration_packages (
      slug, label, tagline, description, base_price_per_person_ars, image_url, available_dates_note, active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      slug,
      label.trim(),
      tagline.trim(),
      String(description).trim(),
      Math.max(0, Math.round(Number(basePricePerPersonArs) || 0)),
      String(imageUrl).trim() || '/images/celebration-event.jpg',
      String(availableDatesNote).trim(),
      active ? 1 : 0
    )
    .run();

  const created = await c.env.DB.prepare('SELECT * FROM celebration_packages WHERE id = ?')
    .bind(result.meta.last_row_id)
    .first();
  return c.json({ package: hydrateCelebrationPackage(created) }, 201);
});

app.patch('/api/admin/celebration-packages/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM celebration_packages WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Propuesta de celebración no encontrada.' }, 404);

  const body = await readJsonBody(c);
  if (Object.keys(body).length === 0) {
    return c.json({ error: 'No se recibieron campos para actualizar.' }, 400);
  }

  await c.env.DB.prepare(
    `UPDATE celebration_packages
     SET label = ?, tagline = ?, description = ?, base_price_per_person_ars = ?,
         image_url = ?, available_dates_note = ?, active = ?
     WHERE id = ?`
  )
    .bind(
      body.label !== undefined ? String(body.label).trim() : existing.label,
      body.tagline !== undefined ? String(body.tagline).trim() : existing.tagline,
      body.description !== undefined ? String(body.description).trim() : existing.description,
      body.basePricePerPersonArs !== undefined
        ? Math.max(0, Math.round(Number(body.basePricePerPersonArs)))
        : existing.base_price_per_person_ars,
      body.imageUrl !== undefined ? String(body.imageUrl).trim() : existing.image_url,
      body.availableDatesNote !== undefined
        ? String(body.availableDatesNote).trim()
        : existing.available_dates_note,
      body.active !== undefined ? (body.active ? 1 : 0) : existing.active,
      id
    )
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM celebration_packages WHERE id = ?')
    .bind(id)
    .first();
  return c.json({ package: hydrateCelebrationPackage(updated) });
});

app.delete('/api/admin/celebration-packages/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT id, label FROM celebration_packages WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Propuesta de celebración no encontrada.' }, 404);
  await c.env.DB.prepare('DELETE FROM celebration_packages WHERE id = ?').bind(id).run();
  return c.json({ message: `Celebración "${existing.label}" eliminada.` });
});

// Admin CRUD Celebration Requests
app.get('/api/admin/celebrations', requireAdmin, async (c) => {
  const res = await c.env.DB.prepare(
    'SELECT * FROM celebration_requests ORDER BY created_at DESC'
  ).all();
  return c.json({
    requests: (res.results || []).map((r) => ({
      ...r,
      addons: JSON.parse(r.addons_json || '[]'),
    })),
  });
});

app.patch('/api/admin/celebrations/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM celebration_requests WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Solicitud no encontrada.' }, 404);

  const body = await readJsonBody(c);
  if (Object.keys(body).length === 0) {
    return c.json({ error: 'No se recibieron campos para actualizar.' }, 400);
  }

  const nextStatus = ['nueva', 'presupuestada', 'confirmada', 'rechazada'].includes(body.status)
    ? body.status
    : existing.status;
  const nextGuests =
    body.guestsCount !== undefined
      ? Math.max(1, Math.round(Number(body.guestsCount)))
      : existing.guests_count;
  const nextTotal =
    body.estimatedTotalArs !== undefined
      ? Math.max(0, Math.round(Number(body.estimatedTotalArs)))
      : existing.estimated_total_ars;
  const nextPerPerson = Math.round(nextTotal / nextGuests);

  await c.env.DB.prepare(
    `UPDATE celebration_requests
     SET status = ?, admin_notes = ?, preferred_date = ?, preferred_time = ?,
         guests_count = ?, estimated_total_ars = ?, price_per_person_ars = ?,
         event_title = ?, notes = ?
     WHERE id = ?`
  )
    .bind(
      nextStatus,
      body.adminNotes !== undefined ? String(body.adminNotes) : existing.admin_notes,
      body.preferredDate !== undefined ? String(body.preferredDate) : existing.preferred_date,
      body.preferredTime !== undefined ? String(body.preferredTime) : existing.preferred_time,
      nextGuests,
      nextTotal,
      nextPerPerson,
      body.eventTitle !== undefined ? String(body.eventTitle).trim() : existing.event_title,
      body.notes !== undefined ? String(body.notes) : existing.notes,
      id
    )
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM celebration_requests WHERE id = ?')
    .bind(id)
    .first();
  return c.json({
    request: {
      ...updated,
      addons: JSON.parse(updated.addons_json || '[]'),
    },
  });
});

app.delete('/api/admin/celebrations/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare(
    'SELECT id, request_code FROM celebration_requests WHERE id = ?'
  )
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Solicitud no encontrada.' }, 404);
  await c.env.DB.prepare('DELETE FROM celebration_requests WHERE id = ?').bind(id).run();
  return c.json({ message: `Solicitud ${existing.request_code} eliminada.` });
});

// Admin Celebration Configurator Settings (4 Sections)
app.get('/api/admin/celebration-config', requireAdmin, async (c) => {
  const cfg = await getCelebrationConfigFromDb(c.env.DB, false);
  return c.json(cfg);
});

app.put('/api/admin/celebration-config/guests', requireAdmin, async (c) => {
  const body = await readJsonBody(c);
  const minGuests = Math.max(1, Math.round(Number(body.minGuests)));
  const maxGuests = Math.max(1, Math.round(Number(body.maxGuests)));
  const defaultGuests = Math.round(Number(body.defaultGuests));

  if (!Number.isFinite(minGuests) || !Number.isFinite(maxGuests) || !Number.isFinite(defaultGuests)) {
    return c.json(
      { error: 'Ingresá valores numéricos válidos para mínimo, máximo y valor por defecto.' },
      400
    );
  }
  if (maxGuests < minGuests) {
    return c.json({ error: 'La cantidad máxima no puede ser menor que la mínima.' }, 400);
  }
  const clampedDefault = Math.min(maxGuests, Math.max(minGuests, defaultGuests));

  await c.env.DB.prepare(
    `INSERT INTO celebration_guest_settings (id, min_guests, max_guests, default_guests, updated_at)
     VALUES (1, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       min_guests = excluded.min_guests,
       max_guests = excluded.max_guests,
       default_guests = excluded.default_guests,
       updated_at = datetime('now')`
  )
    .bind(minGuests, maxGuests, clampedDefault)
    .run();

  return c.json({
    message: 'Configuración de invitados guardada.',
    minGuests,
    maxGuests,
    defaultGuests: clampedDefault,
  });
});

app.post('/api/admin/celebration-config/durations', requireAdmin, async (c) => {
  const { name, hours = 2.5, shortDescription = '', priceAdjustmentArs = 0, active = true } =
    await readJsonBody(c);
  if (!String(name || '').trim()) {
    return c.json({ error: 'Ingresá el nombre de la duración (ej. "2:30 hs").' }, 400);
  }
  const row = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(sort_order), 0) as m FROM celebration_durations'
  ).first();
  const parsedHours = Number(hours) > 0 ? Number(hours) : 2.5;
  const result = await c.env.DB.prepare(
    `INSERT INTO celebration_durations (name, hours, short_description, price_adjustment_ars, active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(
      String(name).trim(),
      parsedHours,
      String(shortDescription || '').trim(),
      Math.max(0, Math.round(Number(priceAdjustmentArs) || 0)),
      active ? 1 : 0,
      Number(row?.m || 0) + 1
    )
    .run();

  return c.json(
    { id: result.meta.last_row_id, config: await getCelebrationConfigFromDb(c.env.DB, false) },
    201
  );
});

app.patch('/api/admin/celebration-config/durations/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM celebration_durations WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Duración no encontrada.' }, 404);

  const body = await readJsonBody(c);
  if (Object.keys(body).length === 0) return c.json({ error: 'No se recibieron cambios.' }, 400);

  await c.env.DB.prepare(
    `UPDATE celebration_durations
     SET name = ?, hours = ?, short_description = ?, price_adjustment_ars = ?, active = ?
     WHERE id = ?`
  )
    .bind(
      body.name !== undefined ? String(body.name).trim() : existing.name,
      body.hours !== undefined && Number(body.hours) > 0 ? Number(body.hours) : existing.hours,
      body.shortDescription !== undefined
        ? String(body.shortDescription).trim()
        : existing.short_description,
      body.priceAdjustmentArs !== undefined
        ? Math.max(0, Math.round(Number(body.priceAdjustmentArs) || 0))
        : existing.price_adjustment_ars,
      body.active !== undefined ? (body.active ? 1 : 0) : existing.active,
      id
    )
    .run();

  return c.json({ config: await getCelebrationConfigFromDb(c.env.DB, false) });
});

app.delete('/api/admin/celebration-config/durations/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT id FROM celebration_durations WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Duración no encontrada.' }, 404);
  await c.env.DB.prepare('DELETE FROM celebration_durations WHERE id = ?').bind(id).run();
  return c.json({
    message: 'Duración eliminada.',
    config: await getCelebrationConfigFromDb(c.env.DB, false),
  });
});

app.post('/api/admin/celebration-config/experiences', requireAdmin, async (c) => {
  const { title, description = '', included = true, extraPerPersonArs = 0, active = true } =
    await readJsonBody(c);
  if (!String(title || '').trim()) {
    return c.json({ error: 'Ingresá el título de la propuesta cerámica.' }, 400);
  }
  const row = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(sort_order), 0) as m FROM celebration_experiences'
  ).first();
  const isIncluded = Boolean(included);
  const extraPrice = isIncluded ? 0 : Math.max(0, Math.round(Number(extraPerPersonArs) || 0));
  const result = await c.env.DB.prepare(
    `INSERT INTO celebration_experiences (slug, title, description, included, extra_price_per_person_ars, active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      makeSlug(title, 'propuesta'),
      String(title).trim(),
      String(description || '').trim(),
      isIncluded ? 1 : 0,
      extraPrice,
      active ? 1 : 0,
      Number(row?.m || 0) + 1
    )
    .run();

  return c.json(
    { id: result.meta.last_row_id, config: await getCelebrationConfigFromDb(c.env.DB, false) },
    201
  );
});

app.patch('/api/admin/celebration-config/experiences/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM celebration_experiences WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Propuesta cerámica no encontrada.' }, 404);

  const body = await readJsonBody(c);
  if (Object.keys(body).length === 0) return c.json({ error: 'No se recibieron cambios.' }, 400);

  const nextIncluded =
    body.included !== undefined ? Boolean(body.included) : Boolean(existing.included);
  const nextExtra =
    body.extraPerPersonArs !== undefined
      ? Math.max(0, Math.round(Number(body.extraPerPersonArs) || 0))
      : existing.extra_price_per_person_ars;

  await c.env.DB.prepare(
    `UPDATE celebration_experiences
     SET title = ?, description = ?, included = ?, extra_price_per_person_ars = ?, active = ?
     WHERE id = ?`
  )
    .bind(
      body.title !== undefined ? String(body.title).trim() : existing.title,
      body.description !== undefined ? String(body.description).trim() : existing.description,
      nextIncluded ? 1 : 0,
      nextIncluded ? 0 : nextExtra,
      body.active !== undefined ? (body.active ? 1 : 0) : existing.active,
      id
    )
    .run();

  return c.json({ config: await getCelebrationConfigFromDb(c.env.DB, false) });
});

app.post('/api/admin/celebration-config/experiences/reorder', requireAdmin, async (c) => {
  const { orderedIds } = await readJsonBody(c);
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return c.json({ error: 'Lista de orden inválida.' }, 400);
  }
  const stmts = orderedIds.map((expId, index) =>
    c.env.DB.prepare('UPDATE celebration_experiences SET sort_order = ? WHERE id = ?').bind(
      index + 1,
      Number(expId)
    )
  );
  await c.env.DB.batch(stmts);
  return c.json({ config: await getCelebrationConfigFromDb(c.env.DB, false) });
});

app.delete('/api/admin/celebration-config/experiences/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT id FROM celebration_experiences WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Propuesta cerámica no encontrada.' }, 404);
  await c.env.DB.prepare('DELETE FROM celebration_experiences WHERE id = ?').bind(id).run();
  return c.json({
    message: 'Propuesta eliminada.',
    config: await getCelebrationConfigFromDb(c.env.DB, false),
  });
});

app.post('/api/admin/celebration-config/addons', requireAdmin, async (c) => {
  const { title, description = '', type = 'per_person', priceArs = 0, active = true } =
    await readJsonBody(c);
  if (!String(title || '').trim()) {
    return c.json({ error: 'Ingresá el título del opcional.' }, 400);
  }
  const pricingType = type === 'flat' ? 'flat' : 'per_person';
  const row = await c.env.DB.prepare(
    'SELECT COALESCE(MAX(sort_order), 0) as m FROM celebration_addons'
  ).first();
  const result = await c.env.DB.prepare(
    `INSERT INTO celebration_addons (slug, title, description, pricing_type, price_ars, active, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      makeSlug(title, 'opcional'),
      String(title).trim(),
      String(description || '').trim(),
      pricingType,
      Math.max(0, Math.round(Number(priceArs) || 0)),
      active ? 1 : 0,
      Number(row?.m || 0) + 1
    )
    .run();

  return c.json(
    { id: result.meta.last_row_id, config: await getCelebrationConfigFromDb(c.env.DB, false) },
    201
  );
});

app.patch('/api/admin/celebration-config/addons/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT * FROM celebration_addons WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Opcional no encontrado.' }, 404);

  const body = await readJsonBody(c);
  if (Object.keys(body).length === 0) return c.json({ error: 'No se recibieron cambios.' }, 400);

  const nextType =
    body.type !== undefined ? (body.type === 'flat' ? 'flat' : 'per_person') : existing.pricing_type;

  await c.env.DB.prepare(
    `UPDATE celebration_addons
     SET title = ?, description = ?, pricing_type = ?, price_ars = ?, active = ?
     WHERE id = ?`
  )
    .bind(
      body.title !== undefined ? String(body.title).trim() : existing.title,
      body.description !== undefined ? String(body.description).trim() : existing.description,
      nextType,
      body.priceArs !== undefined
        ? Math.max(0, Math.round(Number(body.priceArs) || 0))
        : existing.price_ars,
      body.active !== undefined ? (body.active ? 1 : 0) : existing.active,
      id
    )
    .run();

  return c.json({ config: await getCelebrationConfigFromDb(c.env.DB, false) });
});

app.delete('/api/admin/celebration-config/addons/:id', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const existing = await c.env.DB.prepare('SELECT id FROM celebration_addons WHERE id = ?')
    .bind(id)
    .first();
  if (!existing) return c.json({ error: 'Opcional no encontrado.' }, 404);
  await c.env.DB.prepare('DELETE FROM celebration_addons WHERE id = ?').bind(id).run();
  return c.json({
    message: 'Opcional eliminado.',
    config: await getCelebrationConfigFromDb(c.env.DB, false),
  });
});

export default app;
