# Lörien Cerámica — Plataforma Web Full-Stack

Aplicación web profesional y completa para el atelier **Lörien Cerámica** en **Capital Federal, Buenos Aires**, con valores en **Pesos Argentinos (ARS)**.

## Características Principales

- **Talleres Regulares y Seminarios Intensivos (`/talleres`)**: Catálogo filtrable por tipo, técnica, nivel y búsqueda, con detalle completo de programa, docente, materiales incluidos y cupos en tiempo real.
- **Calendario Interactivo en Tiempo Real (`/calendario`)**: Vista mensual con disponibilidad actualizada al instante e inscripción directa desde cualquier fecha.
- **Sistema Real de Inscripciones con SQLite**: Verificación atómica de cupos, descuentos por transferencia bancaria (10% OFF) o seña del 50%, generación de código único (`LOR-2026-XXXX`) y comprobante imprimible.
- **Autogestión de Reservas (`/mi-reserva`)**: Consulta de reservas por código o email, impresión de comprobante y cancelación con liberación automática de cupos.
- **Portal de Alumnas (`/portal-alumnas`)**: Acceso con usuario y contraseña exclusivo para alumnas con inscripción **pagada** (cuentas demo: `julieta.pereyra@gmail.com` / `ceramica2026` o activación con email + código `LOR-...`). Permite confirmar asistencia en cada turno, cancelar con al menos **3 horas de anticipación** para reprogramar en otro horario disponible, o registra la clase como **perdida** si se cancela dentro de las últimas 3 horas.
- **Celebraciones Especiales (`/celebraciones`)**: Cotizador y configurador interactivo en vivo en ARS para cumpleaños creativos, despedidas ("Barro & Copas"), team building corporativo y eventos privados (con descuentos grupales y envío de solicitud con código `CEL-2026-XXXX`).
- **Panel de Administración (`/admin`)**: Acceso protegido (clave por defecto: `lorien2026`) con KPIs en ARS, creación/edición de talleres y nuevas fechas en el calendario, gestión de estados de pago, seguimiento de asistencias de alumnas, exportación CSV de inscriptos y seguimiento de celebraciones especiales.

## Cómo ejecutar el proyecto

```bash
# Instalar dependencias (raíz, servidor y cliente)
npm run install:all

# Iniciar en modo desarrollo (API en :4000 + Frontend en :5173)
npm run dev

# Compilar para producción e iniciar unificado en :4000
npm run build
npm start
```
