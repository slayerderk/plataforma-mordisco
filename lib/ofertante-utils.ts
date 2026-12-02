export function daysUntil(dateString?: string | null): number | null {
  if (!dateString) return null;

  const target = new Date(dateString).getTime();
  if (Number.isNaN(target)) return null;

  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
}

export function vigenciaLabel(dateString?: string | null): string {
  if (!dateString) return 'Sin vencimiento';

  const days = daysUntil(dateString);
  if (days === null) return 'Sin vencimiento';
  if (days < 0) return `Vencido hace ${Math.abs(days)} día(s)`;
  if (days === 0) return 'Vence hoy';
  if (days === 1) return 'Vence mañana';
  return `Vence en ${days} días`;
}

export function vigenciaTone(dateString?: string | null): 'ok' | 'warn' | 'danger' | 'muted' {
  if (!dateString) return 'ok';

  const days = daysUntil(dateString);
  if (days === null) return 'ok';
  if (days < 0) return 'danger';
  if (days <= 3) return 'warn';
  return 'ok';
}

export function estadoPagoLabel(estado?: string | null): string {
  if (estado === 'aprobado') return 'Aprobado';
  if (estado === 'rechazado') return 'Rechazado';
  return 'Pendiente';
}

export function precioPlan(plan: any): number {
  return Number(plan?.precio || 0);
}

export function adEstaVencido(ad: any): boolean {
  if (!ad?.vigente_hasta) return false;
  return new Date(ad.vigente_hasta).getTime() < Date.now();
}
