import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { addDaysToIso, hashPassword } from './auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.resolve(__dirname, '../data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'lorien.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations_log (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('taller', 'seminario', 'servicio')),
      technique TEXT NOT NULL,
      level TEXT NOT NULL,
      short_description TEXT NOT NULL,
      description TEXT NOT NULL,
      price_ars INTEGER NOT NULL,
      duration_label TEXT NOT NULL,
      instructor TEXT NOT NULL,
      instructor_role TEXT NOT NULL,
      image_url TEXT NOT NULL,
      includes_json TEXT NOT NULL DEFAULT '[]',
      featured INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      session_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      schedule_note TEXT NOT NULL DEFAULT '',
      capacity INTEGER NOT NULL DEFAULT 10,
      booked_seats INTEGER NOT NULL DEFAULT 0,
      location TEXT NOT NULL DEFAULT 'Atelier Lörien — Capital Federal, Buenos Aires',
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'full', 'cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT UNIQUE NOT NULL,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      seats INTEGER NOT NULL DEFAULT 1,
      experience_level TEXT NOT NULL DEFAULT 'Sin experiencia previa',
      payment_method TEXT NOT NULL CHECK(payment_method IN ('transferencia', 'mercadopago', 'sena_atelier')),
      discount_ars INTEGER NOT NULL DEFAULT 0,
      total_ars INTEGER NOT NULL,
      amount_due_now_ars INTEGER NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pendiente' CHECK(payment_status IN ('pendiente', 'senado', 'pagado', 'cancelado')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS celebration_packages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      label TEXT NOT NULL,
      tagline TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      base_price_per_person_ars INTEGER NOT NULL DEFAULT 35000,
      image_url TEXT NOT NULL DEFAULT '/images/celebration-event.jpg',
      available_dates_note TEXT NOT NULL DEFAULT 'Viernes, Sábados y Domingos · A coordinar',
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS celebration_guest_settings (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      min_guests INTEGER NOT NULL DEFAULT 6,
      max_guests INTEGER NOT NULL DEFAULT 30,
      default_guests INTEGER NOT NULL DEFAULT 12,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS celebration_durations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      hours REAL NOT NULL DEFAULT 2.5,
      short_description TEXT NOT NULL DEFAULT '',
      price_adjustment_ars INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS celebration_experiences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      included INTEGER NOT NULL DEFAULT 1,
      extra_price_per_person_ars INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS celebration_addons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      pricing_type TEXT NOT NULL DEFAULT 'per_person' CHECK(pricing_type IN ('per_person', 'flat')),
      price_ars INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS celebration_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      request_code TEXT UNIQUE NOT NULL,
      event_type TEXT NOT NULL,
      event_title TEXT NOT NULL,
      preferred_date TEXT NOT NULL,
      preferred_time TEXT NOT NULL,
      guests_count INTEGER NOT NULL,
      duration_hours REAL NOT NULL,
      experience_package TEXT NOT NULL,
      addons_json TEXT NOT NULL DEFAULT '[]',
      estimated_total_ars INTEGER NOT NULL,
      price_per_person_ars INTEGER NOT NULL,
      contact_name TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      contact_phone TEXT NOT NULL,
      company_or_group TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'nueva' CHECK(status IN ('nueva', 'presupuestada', 'confirmada', 'rechazada')),
      admin_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS class_attendances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enrollment_id INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
      student_email TEXT NOT NULL,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      class_number INTEGER NOT NULL DEFAULT 1,
      scheduled_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pendiente' CHECK(status IN ('pendiente', 'confirmada', 'cancelada_reprogramable', 'reprogramada', 'perdida')),
      confirmed_at TEXT,
      cancelled_at TEXT,
      rescheduled_from_id INTEGER,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  migrateCoursesCategoryConstraintIfNeeded();

  const countRow = db.prepare('SELECT COUNT(*) as count FROM courses').get();
  if (countRow.count === 0) {
    seedInitialData();
  }

  seedCelebrationPackagesIfEmpty();
  seedCelebrationConfigIfEmpty();
  applyCatalogCleanupAndKilnMigration();
  ensurePaidEnrollmentsHaveAttendances();
  seedDemoStudentAccounts();
}

function seedCelebrationConfigIfEmpty() {
  // 1. Guest settings
  const guestRow = db.prepare('SELECT id FROM celebration_guest_settings WHERE id = 1').get();
  if (!guestRow) {
    db.prepare(
      'INSERT INTO celebration_guest_settings (id, min_guests, max_guests, default_guests) VALUES (1, 6, 30, 12)'
    ).run();
  }

  // 2. Durations
  const durCount = db.prepare('SELECT COUNT(*) as count FROM celebration_durations').get();
  if (durCount.count === 0) {
    const insertDur = db.prepare(
      `INSERT INTO celebration_durations (name, hours, short_description, price_adjustment_ars, active, sort_order)
       VALUES (?, ?, ?, ?, 1, ?)`
    );
    insertDur.run('2 hs 30 min', 2.5, 'Experiencia Esencial', 0, 1);
    insertDur.run('3 hs 30 min', 3.5, 'Jornada Extendida', 8500, 2);
    insertDur.run('5 hs', 5, 'Atelier Exclusivo Completo', 18000, 3);
  }

  // 3. Ceramic experiences
  const expCount = db.prepare('SELECT COUNT(*) as count FROM celebration_experiences').get();
  if (expCount.count === 0) {
    const insertExp = db.prepare(
      `INSERT INTO celebration_experiences (slug, title, description, included, extra_price_per_person_ars, active, sort_order)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    );
    insertExp.run(
      'modelado-libre',
      'Modelado manual libre (1 pieza + engobes)',
      'Taza, bowl, plato o florero modelado a mano con arcilla gres, decoración con engobes y doble horneada incluida.',
      1,
      0,
      1
    );
    insertExp.run(
      'set-desayuno',
      'Set de desayuno (taza + plato artesanal)',
      'Creación de dos piezas coordinadas, esmaltado final realizado por el atelier en paleta celadón o natural.',
      0,
      8500,
      2
    );
    insertExp.run(
      'torno-y-mano',
      'Experiencia mixta: Torno alfarero + modelado',
      'Rotación guiada por nuestros tornos eléctricos combinada con mesa de modelado manual.',
      0,
      12000,
      3
    );
    insertExp.run(
      'pintura-bizcocho',
      'Esmaltado y pintura sobre piezas bizcochadas',
      'Ideal para grupos que prefieren intervenir piezas listas con pigmentos cerámicos, pinceles y esmalte brillante.',
      0,
      6000,
      4
    );
  }

  // 4. Optional add-ons
  const addonCount = db.prepare('SELECT COUNT(*) as count FROM celebration_addons').get();
  if (addonCount.count === 0) {
    const insertAddon = db.prepare(
      `INSERT INTO celebration_addons (slug, title, description, pricing_type, price_ars, active, sort_order)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    );
    insertAddon.run(
      'catering-artesanal',
      'Merienda / Catering artesanal de pastelería',
      'Scons tibios, budines caseros, cookies de masa madre, fruta de estación y opciones sin TACC.',
      'per_person',
      11500,
      1
    );
    insertAddon.run(
      'barro-y-copas',
      'Barra "Barro & Copas" (vinos, espumante e infusiones)',
      'Selección de vinos boutique argentinos, espumante brut, limonada botánica y té en hebras.',
      'per_person',
      13500,
      2
    );
    insertAddon.run(
      'ambientacion-foto',
      'Ambientación botánica + cobertura fotográfica',
      'Arreglos florales en piezas Lörien y entrega de 40 fotos editadas en alta resolución.',
      'flat',
      78000,
      3
    );
    insertAddon.run(
      'packaging-regalo',
      'Empaque boutique de regalo para las piezas horneadas',
      'Cajas kraft selladas, papel de seda y tarjeta personalizada al retirar las piezas listas.',
      'per_person',
      4200,
      4
    );
    insertAddon.run(
      'atelier-movil',
      'Formato a domicilio en Capital Federal (Atelier Móvil)',
      'Llevamos arcilla, herramientas, delantales y retiro posterior para horneado en nuestro taller.',
      'flat',
      95000,
      5
    );
  }
}

function migrateCoursesCategoryConstraintIfNeeded() {
  const schemaRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'courses'")
    .get();
  if (schemaRow && schemaRow.sql && !schemaRow.sql.includes("'servicio'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.exec('BEGIN IMMEDIATE;');
      db.exec(`
        CREATE TABLE courses_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          slug TEXT UNIQUE NOT NULL,
          title TEXT NOT NULL,
          category TEXT NOT NULL CHECK(category IN ('taller', 'seminario', 'servicio')),
          technique TEXT NOT NULL,
          level TEXT NOT NULL,
          short_description TEXT NOT NULL,
          description TEXT NOT NULL,
          price_ars INTEGER NOT NULL,
          duration_label TEXT NOT NULL,
          instructor TEXT NOT NULL,
          instructor_role TEXT NOT NULL,
          image_url TEXT NOT NULL,
          includes_json TEXT NOT NULL DEFAULT '[]',
          featured INTEGER NOT NULL DEFAULT 0,
          active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO courses_new SELECT * FROM courses;
        DROP TABLE courses;
        ALTER TABLE courses_new RENAME TO courses;
      `);
      db.exec('COMMIT;');
    } catch (err) {
      try {
        db.exec('ROLLBACK;');
      } catch {
        // ignore
      }
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
}

function addDays(baseDate, days) {
  const d = new Date(baseDate);
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function seedCelebrationPackagesIfEmpty() {
  const row = db.prepare('SELECT COUNT(*) as count FROM celebration_packages').get();
  if (row.count > 0) return;

  const insert = db.prepare(`
    INSERT INTO celebration_packages (
      slug, label, tagline, description, base_price_per_person_ars, image_url, available_dates_note, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const defaults = [
    {
      slug: 'cumpleanos',
      label: 'Cumpleaños Creativo',
      tagline: 'Celebrá creando tu propia pieza entre amigos, música y merienda artesanal.',
      description:
        'Cerramos el atelier en exclusiva para tu festejo. Cada invitado modela y decora su propia pieza de cerámica en gres mientras disfrutan de pastelería artesanal, música y un ambiente luminoso en Capital Federal.',
      price: 34000,
      image: '/images/celebration-event.jpg',
      dates: 'Viernes, Sábados y Domingos · Mañana o Tarde',
      order: 1,
    },
    {
      slug: 'despedida',
      label: 'Despedida / Tarde de Amigas',
      tagline: 'Una experiencia cálida de barro, copas y risas en nuestro atelier de CABA.',
      description:
        'Un encuentro boutique pensado para celebrar a la agasajada con calma y estilo: modelado guiado, paleta celadón y natural, brindis con espumante y fotografías del recuerdo.',
      price: 36000,
      image: '/images/celebration-event.jpg',
      dates: 'Jueves a Domingos · 16:00 a 21:00 hs',
      order: 2,
    },
    {
      slug: 'teambuilding',
      label: 'Team Building Corporativo',
      tagline: 'Desconexión creativa para equipos: colaboración táctil y foco fuera de la oficina.',
      description:
        'Actividad diseñada para empresas y estudios creativos en Buenos Aires. Incluye guía docente, materiales completos, opción de catering, factura C y entrega coordinada de las piezas horneadas.',
      price: 42000,
      image: '/images/hero-atelier.jpg',
      dates: 'Lunes a Viernes · Horarios corporativos a medida',
      order: 3,
    },
    {
      slug: 'privado',
      label: 'Aniversario / Evento Privado',
      tagline: 'Baby showers, agasajos íntimos o encuentros a medida con guía docente exclusiva.',
      description:
        'Adaptamos la experiencia cerámica y la ambientación botánica a tu celebración íntima. También disponible en formato Atelier Móvil a domicilio en CABA.',
      price: 35000,
      image: '/images/workshop-handbuilding.jpg',
      dates: 'Todos los días · Fecha a coordinar',
      order: 4,
    },
  ];

  for (const item of defaults) {
    insert.run(
      item.slug,
      item.label,
      item.tagline,
      item.description,
      item.price,
      item.image,
      item.dates,
      item.order
    );
  }
}

function applyCatalogCleanupAndKilnMigration() {
  const migrationName = 'v2_catalog_cleanup_and_kiln_rental';
  const already = db.prepare('SELECT 1 FROM migrations_log WHERE name = ?').get(migrationName);
  if (already) return;

  const removedSlugs = [
    'taller-mensual-torno-alfarero',
    'seminario-intensivo-esmaltes-celadon',
    'seminario-intensivo-taza-botanica',
  ];

  const delStmt = db.prepare('DELETE FROM courses WHERE slug = ?');
  for (const slug of removedSlugs) {
    delStmt.run(slug);
  }

  // Ensure Alquiler de Horno exists
  const kilnExists = db
    .prepare("SELECT id FROM courses WHERE slug = 'alquiler-de-horno-ceramico'")
    .get();

  let kilnCourseId = kilnExists?.id;
  if (!kilnCourseId) {
    const res = db
      .prepare(
        `INSERT INTO courses (
          slug, title, category, technique, level, short_description, description,
          price_ars, duration_label, instructor, instructor_role, image_url, includes_json, featured
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'alquiler-de-horno-ceramico',
        'Alquiler de Horno Cerámico',
        'servicio',
        'Horneado Eléctrico',
        'Todos los niveles',
        'Horneá tus piezas en nuestro horno eléctrico profesional en CABA: bizcocho (1020 °C) y alta temperatura en gres (1220 °C), por placa o cámara completa.',
        'Ponemos a disposición de ceramistas independientes, alumnos y emprendedores nuestro horno eléctrico digital con curva controlada. Podés reservar lugar por placa refractaria o cámara completa tanto para horneada de bizcocho (Cono 06 · 1020 °C) como para esmalte de alta temperatura en gres (Cono 6 · 1220 °C). Revisamos el esmaltado de la base antes de cargar para cuidar tus piezas y las placas.',
        36000,
        'Reserva por placa o cámara · Entrega en 48/72 hs',
        'Equipo Técnico Lörien',
        'Responsable de Hornos y Curvas',
        '/images/kiln-rental.jpg',
        JSON.stringify([
          'Horno eléctrico digital con controlador programable de precisión',
          'Opciones de bizcocho (1020 °C) o alta temperatura gres (1220 °C)',
          'Placas refractarias limpias, pilares y control previo de bases',
          'Asesoramiento técnico sobre pastas y temperaturas compatibles',
          'Aviso por WhatsApp apenas abre el horno para retiro en CABA',
        ]),
        1
      );
    kilnCourseId = Number(res.lastInsertRowid);

    const today = new Date();
    const kilnSessions = [
      { offset: 2, start: '11:00', end: '18:00', note: 'Recepción piezas · Horneada Bizcocho (1020 °C)', cap: 6, booked: 2 },
      { offset: 5, start: '11:00', end: '18:00', note: 'Recepción piezas · Alta Temperatura Gres (1220 °C)', cap: 6, booked: 3 },
      { offset: 11, start: '11:00', end: '18:00', note: 'Recepción piezas · Bizcocho o Esmalte', cap: 6, booked: 1 },
      { offset: 18, start: '11:00', end: '18:00', note: 'Recepción piezas · Alta Temperatura Gres (1220 °C)', cap: 6, booked: 0 },
    ];
    const insertSession = db.prepare(`
      INSERT INTO sessions (course_id, session_date, start_time, end_time, schedule_note, capacity, booked_seats, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'open')
    `);
    for (const ks of kilnSessions) {
      insertSession.run(
        kilnCourseId,
        addDays(today, ks.offset),
        ks.start,
        ks.end,
        ks.note,
        ks.cap,
        ks.booked
      );
    }
  }

  // Mark existing seminar featured so home stays balanced (4 featured items)
  db.prepare("UPDATE courses SET featured = 1 WHERE slug IN ('taller-vajilla-de-autor', 'seminario-primer-encuentro-torno')").run();

  // Ensure Lucía still has a paid demo enrollment if her old seminar was cascaded
  const luciaHasPaid = db
    .prepare("SELECT id FROM enrollments WHERE LOWER(email) = 'lucia.f.ceramica@gmail.com' AND payment_status = 'pagado'")
    .get();
  if (!luciaHasPaid) {
    const semSession = db
      .prepare(
        `SELECT s.id, s.course_id, c.price_ars FROM sessions s
         JOIN courses c ON c.id = s.course_id
         WHERE c.slug = 'seminario-primer-encuentro-torno' AND s.capacity > s.booked_seats
         ORDER BY s.session_date ASC LIMIT 1`
      )
      .get();
    if (semSession) {
      db.prepare(
        `INSERT OR IGNORE INTO enrollments (
          booking_code, session_id, course_id, full_name, email, phone, seats,
          experience_level, payment_method, discount_ars, total_ars, amount_due_now_ars,
          payment_status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pagado', ?)`
      ).run(
        'LOR-2026-1125',
        semSession.id,
        semSession.course_id,
        'Lucía Fernández',
        'lucia.f.ceramica@gmail.com',
        '+54 9 11 4980-7712',
        1,
        'Nivel intermedio',
        'transferencia',
        Math.round(semSession.price_ars * 0.1),
        Math.round(semSession.price_ars * 0.9),
        Math.round(semSession.price_ars * 0.9),
        'Inscripción confirmada.'
      );
    }
  }

  db.prepare('INSERT INTO migrations_log (name) VALUES (?)').run(migrationName);
}

export function ensureAttendancesForPaidEnrollment(enrollmentId) {
  const enrollment = db
    .prepare(
      `SELECT e.*, s.session_date, s.start_time, s.end_time, c.category
       FROM enrollments e
       JOIN sessions s ON s.id = e.session_id
       JOIN courses c ON c.id = e.course_id
       WHERE e.id = ?`
    )
    .get(Number(enrollmentId));

  if (!enrollment || enrollment.payment_status !== 'pagado') return [];

  const existing = db
    .prepare('SELECT id FROM class_attendances WHERE enrollment_id = ?')
    .all(enrollment.id);

  if (existing.length > 0) return existing;

  const totalClasses = enrollment.category === 'taller' ? 4 : 1;
  const insert = db.prepare(`
    INSERT INTO class_attendances (
      enrollment_id, student_email, course_id, session_id, class_number,
      scheduled_date, start_time, end_time, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pendiente')
  `);

  const created = [];
  for (let i = 0; i < totalClasses; i++) {
    const classDate = addDaysToIso(enrollment.session_date, i * 7);
    const res = insert.run(
      enrollment.id,
      enrollment.email.toLowerCase(),
      enrollment.course_id,
      enrollment.session_id,
      i + 1,
      classDate,
      enrollment.start_time,
      enrollment.end_time
    );
    created.push(Number(res.lastInsertRowid));
  }
  return created;
}

function ensurePaidEnrollmentsHaveAttendances() {
  const paidRows = db
    .prepare("SELECT id FROM enrollments WHERE payment_status = 'pagado'")
    .all();
  for (const row of paidRows) {
    ensureAttendancesForPaidEnrollment(row.id);
  }
}

function seedDemoStudentAccounts() {
  const demoEmails = ['julieta.pereyra@gmail.com', 'lucia.f.ceramica@gmail.com'];
  const upsert = db.prepare(`
    INSERT OR IGNORE INTO student_accounts (email, full_name, phone, password_hash)
    VALUES (?, ?, ?, ?)
  `);

  for (const email of demoEmails) {
    const enr = db
      .prepare("SELECT full_name, phone FROM enrollments WHERE LOWER(email) = LOWER(?) AND payment_status = 'pagado' LIMIT 1")
      .get(email);
    if (enr) {
      upsert.run(email.toLowerCase(), enr.full_name, enr.phone, hashPassword('ceramica2026'));
    }
  }
}

function seedInitialData() {
  const courses = [
    {
      slug: 'taller-regular-modelado-manual',
      title: 'Taller Regular de Modelado Manual',
      category: 'taller',
      technique: 'Modelado Manual',
      level: 'Todos los niveles',
      short_description:
        'Un espacio semanal de calma y creación en arcilla gres. Explorá pellizco, plancha, chorizo y esmaltado artesanal a tu propio ritmo.',
      description:
        'Nuestro taller insignia en Capital Federal está pensado tanto para quienes tocan la arcilla por primera vez como para ceramistas que buscan profundizar su lenguaje propio. Trabajamos con pastas de gres de alta temperatura, engobes minerales y la paleta exclusiva de esmaltes celadón y naturales de Lörien.',
      price_ars: 72000,
      duration_label: '4 clases mensuales · 2 hs 30 min c/u',
      instructor: 'Sofía Mendizábal',
      instructor_role: 'Fundadora y Ceramista Directora',
      image_url: '/images/workshop-handbuilding.jpg',
      includes: [
        'Arcilla gres natural e importada sin límite razonable',
        'Todas las herramientas, tornetas y delantales de lino',
        'Esmaltes propios del taller y pigmentos bajo cubierta',
        'Horneadas de bizcocho y alta temperatura (1220°C)',
        'Infusiones de especialidad, té en hebras y budín casero',
      ],
      featured: 1,
    },
    {
      slug: 'taller-vajilla-de-autor',
      title: 'Taller Continuo de Vajilla de Autor',
      category: 'taller',
      technique: 'Vajilla de Autor',
      level: 'Intermedio',
      short_description:
        'Diseñá una colección coherente de platos, cuencos, jarras y piezas de mesa con identidad estética y precisión funcional.',
      description:
        'Orientado a quienes ya tienen nociones básicas y desean proyectar juegos de vajilla completos: moldes de yeso, planchas calibradas, engobes texturados y acabados aptos gastronomía.',
      price_ars: 79000,
      duration_label: '4 clases mensuales · 3 hs c/u',
      instructor: 'Sofía Mendizábal',
      instructor_role: 'Fundadora y Ceramista Directora',
      image_url: '/images/seminar-tableware.jpg',
      includes: [
        'Pastas de gres blanco y moteado con chamote fino',
        'Uso de laminadora profesional y moldes de escayola',
        'Paleta completa de esmaltes aptos vajilla sin plomo',
        'Horneadas incluidas hasta 6 piezas por mes',
        'Cuaderno técnico de fichas de producción',
      ],
      featured: 1,
    },
    {
      slug: 'seminario-primer-encuentro-torno',
      title: 'Seminario Exprés: Primer Encuentro con el Torno',
      category: 'seminario',
      technique: 'Torno Alfarero',
      level: 'Inicial',
      short_description:
        '¿Siempre quisiste probar el torno? Viví una experiencia inmersiva de 3 horas y llevate 2 piezas horneadas y esmaltadas.',
      description:
        'Una sesión intensiva diseñada especialmente para principiantes absolutos. Te guiamos en el centrado del barro, la postura y el levantado de paredes para que logres dos piezas utilitarias.',
      price_ars: 48000,
      duration_label: 'Jornada única · 3 hs',
      instructor: 'Tomás Echeverría',
      instructor_role: 'Maestro Alfarero',
      image_url: '/images/workshop-wheel.jpg',
      includes: [
        'Torno eléctrico individual y arcilla sin límite durante la práctica',
        'Selección de tus 2 mejores piezas para hornear',
        'Retorneado y esmaltado final en color a elección (Celadón, Arena o Nieve)',
        'Copa de bienvenida o té frío botánico',
      ],
      featured: 1,
    },
  ];

  const insertCourse = db.prepare(`
    INSERT INTO courses (
      slug, title, category, technique, level, short_description, description,
      price_ars, duration_label, instructor, instructor_role, image_url, includes_json, featured
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const courseIds = {};
  for (const c of courses) {
    const res = insertCourse.run(
      c.slug,
      c.title,
      c.category,
      c.technique,
      c.level,
      c.short_description,
      c.description,
      c.price_ars,
      c.duration_label,
      c.instructor,
      c.instructor_role,
      c.image_url,
      JSON.stringify(c.includes),
      c.featured
    );
    courseIds[c.slug] = Number(res.lastInsertRowid);
  }

  const today = new Date();
  const sessionsData = [
    { slug: 'taller-regular-modelado-manual', offset: 2, start: '18:30', end: '21:00', note: 'Grupo Vespertino · 4 encuentros', cap: 10, booked: 7 },
    { slug: 'taller-regular-modelado-manual', offset: 5, start: '10:30', end: '13:00', note: 'Grupo Mañana · 4 encuentros', cap: 10, booked: 5 },
    { slug: 'taller-regular-modelado-manual', offset: 12, start: '18:30', end: '21:00', note: 'Nueva Cohorte Vespertina', cap: 10, booked: 3 },
    { slug: 'taller-vajilla-de-autor', offset: 6, start: '17:30', end: '20:30', note: 'Producción de Vajilla · 4 clases', cap: 8, booked: 6 },
    { slug: 'taller-vajilla-de-autor', offset: 19, start: '17:30', end: '20:30', note: 'Cohorte Intermedia · 4 clases', cap: 8, booked: 2 },
    { slug: 'seminario-primer-encuentro-torno', offset: 7, start: '11:00', end: '14:00', note: 'Experiencia Torno Principiantes', cap: 6, booked: 4 },
    { slug: 'seminario-primer-encuentro-torno', offset: 14, start: '11:00', end: '14:00', note: 'Experiencia Torno Principiantes', cap: 6, booked: 2 },
    { slug: 'seminario-primer-encuentro-torno', offset: 25, start: '16:30', end: '19:30', note: 'After Office en el Torno', cap: 6, booked: 1 },
  ];

  const insertSession = db.prepare(`
    INSERT INTO sessions (course_id, session_date, start_time, end_time, schedule_note, capacity, booked_seats, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const createdSessionIds = [];
  for (const s of sessionsData) {
    const status = s.booked >= s.cap ? 'full' : 'open';
    const res = insertSession.run(
      courseIds[s.slug],
      addDays(today, s.offset),
      s.start,
      s.end,
      s.note,
      s.cap,
      s.booked,
      status
    );
    createdSessionIds.push({ id: Number(res.lastInsertRowid), slug: s.slug });
  }

  const insertEnrollment = db.prepare(`
    INSERT INTO enrollments (
      booking_code, session_id, course_id, full_name, email, phone, seats,
      experience_level, payment_method, discount_ars, total_ars, amount_due_now_ars,
      payment_status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertEnrollment.run(
    'LOR-2026-1042',
    createdSessionIds[0].id,
    courseIds['taller-regular-modelado-manual'],
    'Julieta Pereyra',
    'julieta.pereyra@gmail.com',
    '+54 9 11 5432-8910',
    1,
    'Sin experiencia previa',
    'transferencia',
    7200,
    64800,
    64800,
    'pagado',
    'Opción sin TACC para la merienda por favor.'
  );

  insertEnrollment.run(
    'LOR-2026-1088',
    createdSessionIds[3].id,
    courseIds['taller-vajilla-de-autor'],
    'Martín Salgado',
    'martin.salgado@estudio.com.ar',
    '+54 9 11 6201-3344',
    1,
    'Hice modelado manual antes',
    'sena_atelier',
    0,
    79000,
    39500,
    'senado',
    'Consulta por piezas aptas gastronomía.'
  );

  // Seed sample celebration requests
  const insertCelebration = db.prepare(`
    INSERT INTO celebration_requests (
      request_code, event_type, event_title, preferred_date, preferred_time,
      guests_count, duration_hours, experience_package, addons_json,
      estimated_total_ars, price_per_person_ars, contact_name, contact_email,
      contact_phone, company_or_group, notes, status, admin_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertCelebration.run(
    'CEL-2026-3014',
    'despedida',
    'Despedida / Tarde de Amigas',
    addDays(today, 15),
    '17:00',
    12,
    3.5,
    'Set de desayuno (taza + plato artesanal)',
    JSON.stringify(['Merienda / Catering artesanal de pastelería', 'Barra "Barro & Copas" (vinos, espumante e infusiones)']),
    967500,
    80625,
    'Agustina Morales',
    'agus.morales@gmail.com',
    '+54 9 11 5870-1204',
    'Despedida de Mica',
    'Queremos ambientación en tonos celadón y blanco, y música tranquila.',
    'confirmada',
    'Seña del 40% recibida por transferencia.'
  );

  insertCelebration.run(
    'CEL-2026-3049',
    'teambuilding',
    'Team Building Corporativo',
    addDays(today, 22),
    '14:30',
    18,
    2.5,
    'Modelado manual libre (1 pieza + engobes)',
    JSON.stringify(['Merienda / Catering artesanal de pastelería', 'Empaque boutique de regalo para las piezas horneadas']),
    1000800,
    55600,
    'Federico Lemos',
    'flemos@norteestudio.com.ar',
    '+54 9 11 4120-9908',
    'Norte Diseño Digital (Palermo)',
    'Necesitamos Factura C y retiro coordinado de piezas.',
    'presupuestada',
    'Presupuesto formal enviado por mail.'
  );
}
