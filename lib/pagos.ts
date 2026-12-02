import type { SupabaseClient } from '@supabase/supabase-js';

type ActivacionOk = {
  ok: true;
  pagoId: string;
  vigenteHasta: string | null;
  yaAprobado?: boolean;
};

type ActivacionError = {
  ok: false;
  error: string;
};

export type ActivacionResult = ActivacionOk | ActivacionError;

type ActivarCuponInput = {
  anuncioId: string;
  planId: string;
  cuponCodigo: string;
  metodo?: string | null;
  usuarioId: string;
  esAdmin?: boolean;
};

function normalizarMetodo(metodo?: string | null) {
  return metodo === 'plin' ? 'plin' : 'yape';
}

function sumarDiasVigencia(base: Date, dias: number) {
  const vigente = new Date(base.getTime());
  if (dias > 0) vigente.setDate(vigente.getDate() + dias);
  vigente.setHours(23, 59, 59, 999);
  return vigente;
}

function calcularVigencia(vigenteActual: string | null | undefined, dias: number) {
  const ahora = Date.now();
  const actual = vigenteActual ? new Date(vigenteActual).getTime() : 0;
  const base = new Date(Math.max(ahora, Number.isFinite(actual) ? actual : 0));
  return sumarDiasVigencia(base, dias);
}

async function activarAnuncio(
  service: SupabaseClient,
  anuncioId: string,
  plan: { id: string; es_destacado?: boolean | null; dias_duracion?: number | null },
  vigenteHasta: string | null
) {
  const { error } = await service
    .from('anuncios')
    .update({
      activo: true,
      es_vip: Boolean(plan.es_destacado),
      plan_id: plan.id,
      vigente_hasta: vigenteHasta,
      ultima_republicacion: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', anuncioId);

  return error;
}

/**
 * Aprueba un pago pendiente y activa el anuncio con la vigencia del plan.
 * Se hace desde el servidor con service role para no depender de RPCs que
 * pueden quedar desactualizadas frente al esquema real de la base de datos.
 */
export async function aprobarPago(
  service: SupabaseClient,
  pagoId: string,
  aprobadoPor: string | null,
  _origen: 'panel_admin' | 'whatsapp_magic_link' | 'automatico' = 'panel_admin'
): Promise<ActivacionResult> {
  const { data: pago, error: pagoError } = await service
    .from('pagos')
    .select('id, anuncio_id, plan_id, cupon_id, estado, created_at')
    .eq('id', pagoId)
    .maybeSingle();

  if (pagoError) return { ok: false, error: pagoError.message };
  if (!pago) return { ok: false, error: 'not_found' };

  const { data: anuncio, error: anuncioError } = await service
    .from('anuncios')
    .select('id, vigente_hasta')
    .eq('id', pago.anuncio_id)
    .maybeSingle();

  if (anuncioError) return { ok: false, error: anuncioError.message };
  if (!anuncio) return { ok: false, error: 'anuncio_not_found' };

  if (pago.estado === 'aprobado') {
    return {
      ok: true,
      pagoId: pago.id,
      vigenteHasta: anuncio.vigente_hasta || null,
      yaAprobado: true,
    };
  }

  const { data: plan, error: planError } = await service
    .from('planes')
    .select('id, es_destacado, dias_duracion')
    .eq('id', pago.plan_id)
    .eq('activo', true)
    .maybeSingle();

  if (planError) return { ok: false, error: planError.message };
  if (!plan) return { ok: false, error: 'plan_not_found' };

  if (pago.cupon_id) {
    const { data: cupon, error: cuponError } = await service
      .from('cupones')
      .select('id, activo, fecha_expiracion, usos_maximos, usos_actuales')
      .eq('id', pago.cupon_id)
      .maybeSingle();

    if (cuponError) return { ok: false, error: cuponError.message };
    if (!cupon || cupon.activo !== true) return { ok: false, error: 'cupon_invalido' };

    if (cupon.fecha_expiracion && new Date(cupon.fecha_expiracion).getTime() < Date.now()) {
      return { ok: false, error: 'cupon_expirado' };
    }

    if (
      cupon.usos_maximos != null &&
      Number(cupon.usos_actuales || 0) >= Number(cupon.usos_maximos)
    ) {
      return { ok: false, error: 'cupon_agotado' };
    }

    const { error: usoError } = await service
      .from('cupones')
      .update({ usos_actuales: Number(cupon.usos_actuales || 0) + 1 })
      .eq('id', cupon.id);

    if (usoError) return { ok: false, error: usoError.message };
  }

  const dias = Number(plan.dias_duracion || 0);
  const vigente = calcularVigencia(anuncio.vigente_hasta, dias).toISOString();

  const { error: updatePagoError } = await service
    .from('pagos')
    .update({
      estado: 'aprobado',
      fecha_aprobacion: new Date().toISOString(),
      aprobado_por: aprobadoPor,
      token_usado: true,
    })
    .eq('id', pago.id);

  if (updatePagoError) return { ok: false, error: updatePagoError.message };

  const activarError = await activarAnuncio(service, anuncio.id, plan, vigente);
  if (activarError) return { ok: false, error: activarError.message };

  return { ok: true, pagoId: pago.id, vigenteHasta: vigente };
}

/**
 * Activa un anuncio cuando un cupón cubre el 100% del plan.
 * Evita la RPC `activar_anuncio_con_cupon`, que falla si la base aún no
 * tiene la columna `pagos.origen_aprobacion`.
 */
export async function activarAnuncioConCupon(
  service: SupabaseClient,
  input: ActivarCuponInput
): Promise<ActivacionResult> {
  const { anuncioId, planId, cuponCodigo, metodo, usuarioId, esAdmin = false } = input;

  const { data: anuncio, error: anuncioError } = await service
    .from('anuncios')
    .select('id, usuario_id, vigente_hasta')
    .eq('id', anuncioId)
    .maybeSingle();

  if (anuncioError) return { ok: false, error: anuncioError.message };
  if (!anuncio) return { ok: false, error: 'not_found' };
  if (anuncio.usuario_id !== usuarioId && !esAdmin) return { ok: false, error: 'forbidden' };

  const { data: plan, error: planError } = await service
    .from('planes')
    .select('id, precio, es_destacado, dias_duracion')
    .eq('id', planId)
    .eq('activo', true)
    .maybeSingle();

  if (planError) return { ok: false, error: planError.message };
  if (!plan) return { ok: false, error: 'plan_not_found' };

  const codigo = cuponCodigo.trim();
  if (!codigo) return { ok: false, error: 'cupon_invalido' };

  const { data: cupon, error: cuponError } = await service
    .from('cupones')
    .select('id, codigo, porcentaje_descuento, monto_fijo_descuento, activo, fecha_expiracion, usos_maximos, usos_actuales')
    .ilike('codigo', codigo)
    .eq('activo', true)
    .maybeSingle();

  if (cuponError) return { ok: false, error: cuponError.message };
  if (!cupon) return { ok: false, error: 'cupon_invalido' };

  if (cupon.fecha_expiracion && new Date(cupon.fecha_expiracion).getTime() < Date.now()) {
    return { ok: false, error: 'cupon_expirado' };
  }

  if (
    cupon.usos_maximos != null &&
    Number(cupon.usos_actuales || 0) >= Number(cupon.usos_maximos)
  ) {
    return { ok: false, error: 'cupon_agotado' };
  }

  const precio = Number(plan.precio || 0);
  const descuentoFijo = Number(cupon.monto_fijo_descuento || 0);
  const descuentoPorcentaje = Number(cupon.porcentaje_descuento || 0);

  let descuento = 0;
  if (descuentoFijo > 0) descuento = Math.min(precio, descuentoFijo);
  else if (descuentoPorcentaje > 0) descuento = (precio * descuentoPorcentaje) / 100;

  if (descuento <= 0) return { ok: false, error: 'cupon_invalido' };

  const total = Math.max(0, precio - descuento);
  if (total > 0) return { ok: false, error: 'requiere_pago' };

  const { error: usoError } = await service
    .from('cupones')
    .update({ usos_actuales: Number(cupon.usos_actuales || 0) + 1 })
    .eq('id', cupon.id);

  if (usoError) return { ok: false, error: usoError.message };

  const dias = Number(plan.dias_duracion || 0);
  const vigente = calcularVigencia(anuncio.vigente_hasta, dias).toISOString();
  const ahora = new Date().toISOString();

  const { data: pago, error: pagoError } = await service
    .from('pagos')
    .insert({
      anuncio_id: anuncio.id,
      plan_id: plan.id,
      cupon_id: cupon.id,
      metodo: normalizarMetodo(metodo),
      monto_esperado: 0,
      comprobante_url: 'cupon-100',
      estado: 'aprobado',
      fecha_aprobacion: ahora,
      aprobado_por: usuarioId,
      token_usado: true,
    })
    .select('id')
    .single();

  if (pagoError) return { ok: false, error: pagoError.message };

  const activarError = await activarAnuncio(service, anuncio.id, plan, vigente);
  if (activarError) return { ok: false, error: activarError.message };

  return { ok: true, pagoId: pago.id, vigenteHasta: vigente };
}
