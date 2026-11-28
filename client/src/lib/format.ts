export function formatARS(amount: number): string {
  const formatted = new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0));
  return `$ ${formatted} ARS`;
}

export function formatShortARS(amount: number): string {
  const formatted = new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0));
  return `$ ${formatted}`;
}

export function formatDateES(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('es-AR', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function formatLongDateES(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function paymentMethodLabel(method: string): string {
  switch (method) {
    case 'transferencia':
      return 'Transferencia Bancaria (10% OFF)';
    case 'mercadopago':
      return 'Mercado Pago / Tarjeta';
    case 'sena_atelier':
      return 'Seña 50% (saldo en el atelier)';
    default:
      return method;
  }
}

export function paymentStatusMeta(status: string): { label: string; className: string } {
  switch (status) {
    case 'pagado':
      return { label: 'Pagado', className: 'bg-[#E2F2EE] text-[#28534B] border-[#B6DDD4]' };
    case 'senado':
      return { label: 'Señado (50%)', className: 'bg-[#F5EBD8] text-[#7D561E] border-[#E5CF9E]' };
    case 'pendiente':
      return { label: 'Pendiente de pago', className: 'bg-[#F3ECE6] text-[#8C5338] border-[#DFC7B9]' };
    case 'cancelado':
      return { label: 'Cancelado', className: 'bg-stone-200 text-stone-600 border-stone-300' };
    default:
      return { label: status, className: 'bg-stone-100 text-stone-700 border-stone-200' };
  }
}

export function celebrationStatusMeta(status: string): { label: string; className: string } {
  switch (status) {
    case 'confirmada':
      return { label: 'Confirmada', className: 'bg-[#E2F2EE] text-[#28534B] border-[#B6DDD4]' };
    case 'presupuestada':
      return { label: 'Presupuestada', className: 'bg-[#E8EEF5] text-[#2C4A6E] border-[#C4D4E8]' };
    case 'nueva':
      return { label: 'Nueva consulta', className: 'bg-[#F5EBD8] text-[#7D561E] border-[#E5CF9E]' };
    case 'rechazada':
      return { label: 'Descartada', className: 'bg-stone-200 text-stone-600 border-stone-300' };
    default:
      return { label: status, className: 'bg-stone-100 text-stone-700 border-stone-200' };
  }
}

export function attendanceStatusMeta(status: string): { label: string; className: string } {
  switch (status) {
    case 'confirmada':
      return { label: 'Asistencia confirmada', className: 'bg-[#E2F2EE] text-[#28534B] border-[#B6DDD4]' };
    case 'pendiente':
      return { label: 'Pendiente de confirmar', className: 'bg-[#F5EBD8] text-[#7D561E] border-[#E5CF9E]' };
    case 'cancelada_reprogramable':
      return {
        label: 'Cancelada · Reprogramable',
        className: 'bg-[#E8EEF5] text-[#2C4A6E] border-[#C4D4E8]',
      };
    case 'reprogramada':
      return { label: 'Reprogramada', className: 'bg-[#EFECE6] text-[#4A5755] border-[#D9D3C7]' };
    case 'perdida':
      return { label: 'Clase perdida', className: 'bg-[#FAE6DC] text-[#9A3E20] border-[#E5B8A5]' };
    default:
      return { label: status, className: 'bg-stone-100 text-stone-700 border-stone-200' };
  }
}

export function formatCountdownHours(hours: number): string {
  if (hours <= 0) return 'Turno finalizado o en curso';
  if (hours < 1) {
    const mins = Math.max(1, Math.round(hours * 60));
    return `Faltan ${mins} min`;
  }
  if (hours < 24) {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return m > 0 ? `Faltan ${h} hs ${m} min` : `Faltan ${h} hs`;
  }
  const days = Math.floor(hours / 24);
  const remHours = Math.round(hours % 24);
  return remHours > 0
    ? `Faltan ${days} ${days === 1 ? 'día' : 'días'} y ${remHours} hs`
    : `Faltan ${days} ${days === 1 ? 'día' : 'días'}`;
}

export function categoryLabel(category: string): string {
  switch (category) {
    case 'taller':
      return 'Taller Regular';
    case 'seminario':
      return 'Seminario Intensivo';
    case 'servicio':
      return 'Servicio · Horno';
    default:
      return category;
  }
}

export function categoryShortLabel(category: string): string {
  switch (category) {
    case 'taller':
      return 'Taller';
    case 'seminario':
      return 'Seminario';
    case 'servicio':
      return 'Horno';
    default:
      return category;
  }
}
