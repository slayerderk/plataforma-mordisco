import { normalizarTelefonoPeru } from './whatsapp';

/** Convierte cualquier formato peruano aceptado a E.164 (+51xxxxxxxxx). */
export function telefonoE164(valor: string): string | null {
  const telefono = normalizarTelefonoPeru(String(valor || ''));

  if (!/^51\d{9}$/.test(telefono)) return null;

  return `+${telefono}`;
}

/** El usuario "admin" entra con este número; la clave se valida en Supabase Auth. */
export function getAdminPhone(): string {
  return process.env.NEXT_PUBLIC_ADMIN_PHONE || '+51900000000';
}
