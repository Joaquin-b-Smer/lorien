-- Lörien Cerámica — Seed inicial para Cloudflare D1

-- 1. Talleres, Seminarios y Alquiler de Horno
INSERT OR IGNORE INTO courses (
  id, slug, title, category, technique, level, short_description, description,
  price_ars, duration_label, instructor, instructor_role, image_url, includes_json, featured, active
) VALUES
(
  1,
  'taller-regular-modelado-manual',
  'Taller Regular de Modelado Manual',
  'taller',
  'Modelado Manual',
  'Todos los niveles',
  'Un espacio semanal de calma y creación en arcilla. Explorá pellizco, plancha, chorizo y esmaltado artesanal a tu propio ritmo.',
  'Nuestro taller insignia en Capital Federal está pensado tanto para quienes tocan la arcilla por primera vez como para ceramistas que buscan profundizar su lenguaje propio. Trabajamos con pastas cerámicas de calidad, engobes minerales y la paleta exclusiva de esmaltes celadón y naturales de Lörien.',
  72000,
  '4 clases mensuales · 2 hs 30 min c/u',
  'Sofía Mendizábal',
  'Fundadora y Ceramista Directora',
  '/images/workshop-handbuilding.jpg',
  '["Arcilla natural e importada sin límite razonable","Todas las herramientas, tornetas y delantales de lino","Esmaltes propios del taller y pigmentos bajo cubierta","Horneadas de bizcocho y esmalte incluidas","Infusiones de especialidad, té en hebras y budín casero"]',
  1,
  1
),
(
  2,
  'taller-vajilla-de-autor',
  'Taller Continuo de Vajilla de Autor',
  'taller',
  'Vajilla de Autor',
  'Intermedio',
  'Diseñá una colección coherente de platos, cuencos, jarras y piezas de mesa con identidad estética y precisión funcional.',
  'Orientado a quienes ya tienen nociones básicas y desean proyectar juegos de vajilla completos: moldes de yeso, planchas calibradas, engobes texturados y acabados aptos gastronomía.',
  79000,
  '4 clases mensuales · 3 hs c/u',
  'Sofía Mendizábal',
  'Fundadora y Ceramista Directora',
  '/images/seminar-tableware.jpg',
  '["Pastas blancas y moteadas con chamote fino","Uso de laminadora profesional y moldes de escayola","Paleta completa de esmaltes aptos vajilla sin plomo","Horneadas incluidas hasta 6 piezas por mes","Cuaderno técnico de fichas de producción"]',
  1,
  1
),
(
  3,
  'seminario-primer-encuentro-torno',
  'Seminario Exprés: Primer Encuentro con el Torno',
  'seminario',
  'Torno Alfarero',
  'Inicial',
  '¿Siempre quisiste probar el torno? Viví una experiencia inmersiva de 3 horas y llevate 2 piezas horneadas y esmaltadas.',
  'Una sesión intensiva diseñada especialmente para principiantes absolutos. Te guiamos en el centrado del barro, la postura y el levantado de paredes para que logres dos piezas utilitarias.',
  48000,
  'Jornada única · 3 hs',
  'Tomás Echeverría',
  'Maestro Alfarero',
  '/images/workshop-wheel.jpg',
  '["Torno eléctrico individual y arcilla sin límite durante la práctica","Selección de tus 2 mejores piezas para hornear","Retorneado y esmaltado final en color a elección (Celadón, Arena o Nieve)","Copa de bienvenida o té frío botánico"]',
  0,
  1
),
(
  4,
  'alquiler-de-horno-ceramico',
  'Alquiler de Horno Cerámico',
  'servicio',
  'Horneado Eléctrico',
  'Todos los niveles',
  'Horneá tus piezas en nuestro horno eléctrico profesional en CABA: bizcocho (1020 °C) y esmalte (1060 °C), por placa o cámara completa.',
  'Ponemos a disposición de ceramistas independientes, alumnos y emprendedores nuestro horno eléctrico digital con curva controlada. Podés reservar lugar por placa refractaria o cámara completa con revisión previa de bases para cuidar tus piezas.',
  36000,
  'Reserva por placa o cámara · Entrega en 48/72 hs',
  'Equipo Técnico Lörien',
  'Responsable de Hornos y Curvas',
  '/images/kiln-rental.jpg',
  '["Horno eléctrico digital con controlador programable de precisión","Opciones de bizcocho (1020 °C) o esmalte (1060 °C)","Placas refractarias limpias, pilares y control previo de bases","Asesoramiento técnico sobre pastas y temperaturas compatibles","Aviso por WhatsApp apenas abre el horno para retiro en CABA"]',
  1,
  1
);

-- 2. Fechas y turnos próximos (dinámicos respecto al día en que se ejecuta el seed en horario Buenos Aires UTC-3)
INSERT OR IGNORE INTO sessions (id, course_id, session_date, start_time, end_time, schedule_note, capacity, booked_seats, status) VALUES
(1, 1, date('now', '-3 hours', '+2 days'), '18:30', '21:00', 'Grupo Vespertino · 4 encuentros', 10, 7, 'open'),
(2, 1, date('now', '-3 hours', '+5 days'), '10:30', '13:00', 'Grupo Mañana · 4 encuentros', 10, 5, 'open'),
(3, 1, date('now', '-3 hours', '+12 days'), '18:30', '21:00', 'Nueva Cohorte Vespertina', 10, 3, 'open'),
(4, 2, date('now', '-3 hours', '+6 days'), '17:30', '20:30', 'Producción de Vajilla · 4 clases', 8, 6, 'open'),
(5, 2, date('now', '-3 hours', '+19 days'), '17:30', '20:30', 'Cohorte Intermedia · 4 clases', 8, 2, 'open'),
(6, 3, date('now', '-3 hours', '+7 days'), '11:00', '14:00', 'Experiencia Torno Principiantes', 6, 4, 'open'),
(7, 3, date('now', '-3 hours', '+14 days'), '11:00', '14:00', 'Experiencia Torno Principiantes', 6, 2, 'open'),
(8, 3, date('now', '-3 hours', '+25 days'), '16:30', '19:30', 'After Office en el Torno', 6, 1, 'open'),
(9, 4, date('now', '-3 hours', '+2 days'), '11:00', '18:00', 'Recepción piezas · Horneada Bizcocho (1020 °C)', 6, 2, 'open'),
(10, 4, date('now', '-3 hours', '+5 days'), '11:00', '18:00', 'Recepción piezas · Horneada Esmalte (1060 °C)', 6, 3, 'open'),
(11, 4, date('now', '-3 hours', '+11 days'), '11:00', '18:00', 'Recepción piezas · Bizcocho o Esmalte', 6, 1, 'open'),
(12, 4, date('now', '-3 hours', '+18 days'), '11:00', '18:00', 'Recepción piezas · Horneada Esmalte (1060 °C)', 6, 0, 'open');

-- 3. Paquetes de Celebraciones Especiales
INSERT OR IGNORE INTO celebration_packages (
  id, slug, label, tagline, description, base_price_per_person_ars, image_url, available_dates_note, active, sort_order
) VALUES
(
  1, 'cumpleanos', 'Cumpleaños Creativo',
  'Celebrá creando tu propia pieza entre amigos, música y merienda artesanal.',
  'Cerramos el atelier en exclusiva para tu festejo. Cada invitado modela y decora su propia pieza de cerámica mientras disfrutan de pastelería artesanal, música y un ambiente luminoso en Capital Federal.',
  34000, '/images/celebration-event.jpg', 'Viernes (todo el día), Sábados, Domingos y Lunes (tarde/noche)', 1, 1
),
(
  2, 'despedida', 'Despedida / Tarde de Amigas',
  'Una experiencia cálida de barro, copas y risas en nuestro atelier de CABA.',
  'Un encuentro boutique pensado para celebrar a la agasajada con calma y estilo: modelado guiado, paleta celadón y natural, brindis con espumante y fotografías del recuerdo.',
  36000, '/images/celebration-event.jpg', 'Viernes, Sábados, Domingos y Lunes · Tarde / Noche', 1, 2
),
(
  3, 'teambuilding', 'Team Building Corporativo',
  'Desconexión creativa para equipos: colaboración táctil y foco fuera de la oficina.',
  'Actividad diseñada para empresas y estudios creativos en Buenos Aires. Incluye guía docente, materiales completos, opción de catering, factura C y entrega coordinada de las piezas horneadas.',
  42000, '/images/hero-atelier.jpg', 'Viernes (10:00 a 22:00) y Lunes (14:00 a 22:00)', 1, 3
),
(
  4, 'privado', 'Aniversario / Evento Privado',
  'Baby showers, agasajos íntimos o encuentros a medida con guía docente exclusiva.',
  'Adaptamos la experiencia cerámica y la ambientación botánica a tu celebración íntima. También disponible en formato Atelier Móvil a domicilio en CABA.',
  35000, '/images/workshop-handbuilding.jpg', 'Viernes, Sábado, Domingo y Lunes · Mín. 7 días de anticipación', 1, 4
);

-- 4. Configuración Dinámica de Celebraciones (4 secciones)
INSERT OR IGNORE INTO celebration_guest_settings (id, min_guests, max_guests, default_guests)
VALUES (1, 6, 30, 12);

INSERT OR IGNORE INTO celebration_durations (id, name, hours, short_description, price_adjustment_ars, active, sort_order) VALUES
(1, '2 hs 30 min', 2.5, 'Experiencia Esencial', 0, 1, 1),
(2, '3 hs 30 min', 3.5, 'Jornada Extendida', 8500, 1, 2),
(3, '5 hs', 5, 'Atelier Exclusivo Completo', 18000, 1, 3);

INSERT OR IGNORE INTO celebration_experiences (id, slug, title, description, included, extra_price_per_person_ars, active, sort_order) VALUES
(1, 'modelado-libre', 'Modelado manual libre (1 pieza + engobes)', 'Taza, bowl, plato o florero modelado a mano con arcilla, decoración con engobes y doble horneada incluida.', 1, 0, 1, 1),
(2, 'set-desayuno', 'Set de desayuno (taza + plato artesanal)', 'Creación de dos piezas coordinadas, esmaltado final realizado por el atelier en paleta celadón o natural.', 0, 8500, 1, 2),
(3, 'torno-y-mano', 'Experiencia mixta: Torno alfarero + modelado', 'Rotación guiada por nuestros tornos eléctricos combinada con mesa de modelado manual.', 0, 12000, 1, 3),
(4, 'pintura-bizcocho', 'Esmaltado y pintura sobre piezas bizcochadas', 'Ideal para grupos que prefieren intervenir piezas listas con pigmentos cerámicos, pinceles y esmalte brillante.', 0, 6000, 1, 4);

INSERT OR IGNORE INTO celebration_addons (id, slug, title, description, pricing_type, price_ars, active, sort_order) VALUES
(1, 'catering-artesanal', 'Merienda / Catering artesanal de pastelería', 'Scons tibios, budines caseros, cookies de masa madre, fruta de estación y opciones sin TACC.', 'per_person', 11500, 1, 1),
(2, 'barro-y-copas', 'Barra "Barro & Copas" (vinos, espumante e infusiones)', 'Selección de vinos boutique argentinos, espumante brut, limonada botánica y té en hebras.', 'per_person', 13500, 1, 2),
(3, 'ambientacion-foto', 'Ambientación botánica + cobertura fotográfica', 'Arreglos florales en piezas Lörien y entrega de 40 fotos editadas en alta resolución.', 'flat', 78000, 1, 3),
(4, 'packaging-regalo', 'Empaque boutique de regalo para las piezas horneadas', 'Cajas kraft selladas, papel de seda y tarjeta personalizada al retirar las piezas listas.', 'per_person', 4200, 1, 4),
(5, 'atelier-movil', 'Formato a domicilio en Capital Federal (Atelier Móvil)', 'Llevamos arcilla, herramientas, delantales y retiro posterior para horneado en nuestro taller.', 'flat', 95000, 1, 5);

-- 5. Inscripciones de ejemplo
INSERT OR IGNORE INTO enrollments (
  id, booking_code, session_id, course_id, full_name, email, phone, seats,
  experience_level, payment_method, discount_ars, total_ars, amount_due_now_ars,
  payment_status, notes
) VALUES
(1, 'LOR-2026-1042', 1, 1, 'Julieta Pereyra', 'julieta.pereyra@gmail.com', '+54 9 11 5432-8910', 1, 'Sin experiencia previa', 'transferencia', 7200, 64800, 64800, 'pagado', 'Opción sin TACC para la merienda por favor.'),
(2, 'LOR-2026-1088', 4, 2, 'Martín Salgado', 'martin.salgado@estudio.com.ar', '+54 9 11 6201-3344', 1, 'Hice modelado manual antes', 'sena_atelier', 0, 79000, 39500, 'senado', 'Consulta por piezas aptas gastronomía.'),
(3, 'LOR-2026-1125', 6, 3, 'Lucía Fernández', 'lucia.f.ceramica@gmail.com', '+54 9 11 4980-7712', 1, 'Nivel intermedio', 'transferencia', 4800, 43200, 43200, 'pagado', 'Inscripción confirmada.');

-- 6. Cuentas demo del Portal de Alumnas (contraseña: ceramica2026)
INSERT OR IGNORE INTO student_accounts (email, full_name, phone, password_hash) VALUES
('julieta.pereyra@gmail.com', 'Julieta Pereyra', '+54 9 11 5432-8910', 'pbkdf2:6c6f7269656e3230323673616c743031:c51f2f654dbe4f4bfc9f92bdf9d1adfd082908fc880404e4b4335e077424ec0f'),
('lucia.f.ceramica@gmail.com', 'Lucía Fernández', '+54 9 11 4980-7712', 'pbkdf2:6c6f7269656e3230323673616c743031:c51f2f654dbe4f4bfc9f92bdf9d1adfd082908fc880404e4b4335e077424ec0f');

-- 7. Solicitudes de celebraciones de ejemplo
INSERT OR IGNORE INTO celebration_requests (
  id, request_code, event_type, event_title, preferred_date, preferred_time,
  guests_count, duration_hours, experience_package, addons_json,
  estimated_total_ars, price_per_person_ars, contact_name, contact_email,
  contact_phone, company_or_group, notes, status, admin_notes
) VALUES
(
  1, 'CEL-2026-3014', 'despedida', 'Despedida / Tarde de Amigas',
  date('now', '-3 hours', '+15 days'), '17:00', 12, 3.5,
  'Set de desayuno (taza + plato artesanal)',
  '["Merienda / Catering artesanal de pastelería","Barra \"Barro & Copas\" (vinos, espumante e infusiones)"]',
  936000, 78000, 'Agustina Morales', 'agus.morales@gmail.com', '+54 9 11 5870-1204',
  'Despedida de Mica', 'Queremos ambientación en tonos celadón y blanco.', 'confirmada',
  'Seña del 40% recibida por transferencia.'
),
(
  2, 'CEL-2026-3049', 'teambuilding', 'Team Building Corporativo',
  date('now', '-3 hours', '+22 days'), '15:00', 18, 2.5,
  'Modelado manual libre (1 pieza + engobes)',
  '["Merienda / Catering artesanal de pastelería","Empaque boutique de regalo para las piezas horneadas"]',
  1000800, 55600, 'Federico Lemos', 'flemos@norteestudio.com.ar', '+54 9 11 4120-9908',
  'Norte Diseño Digital (Palermo)', 'Necesitamos Factura C y retiro coordinado.', 'presupuestada',
  'Presupuesto formal enviado por mail.'
);
