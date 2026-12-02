import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { enviarWhatsApp } from '@/lib/whatsapp-server';
import { generarCodigoOtp, hashOtp } from '@/lib/otp';
import { telefonoE164 } from '@/lib/auth-telefono';

export const runtime = 'nodejs';

const MENSAJE_GENERICO = 'Si el número tiene una cuenta, te enviamos un código por WhatsApp.';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const telefono = telefonoE164(String(body.telefono || ''));

    if (!telefono) {
      return NextResponse.json(
        { ok: false, error: 'Ingresa un número de celular peruano válido (9 dígitos).' },
        { status: 400 }
      );
    }

    const supabase = createServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, error: 'Falta SUPABASE_SERVICE_ROLE_KEY.' },
        { status: 500 }
      );
    }

    // No revelamos si el número existe: buscamos en silencio.
    const { data: usuarios, error: errorUsuarios } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });

    if (errorUsuarios) {
      return NextResponse.json(
        { ok: false, error: 'No se pudo procesar la solicitud.' },
        { status: 500 }
      );
    }

    const usuario = usuarios?.users?.find(
      (u) => (u.phone || '').replace(/\D/g, '') === telefono.replace(/\D/g, '')
    );
    if (!usuario) {
      return NextResponse.json({ ok: true, message: MENSAJE_GENERICO });
    }

    const { data: anterior } = await supabase
      .from('recuperaciones_clave')
      .select('ultimo_envio')
      .eq('telefono', telefono)
      .maybeSingle();

    if (anterior?.ultimo_envio && new Date(anterior.ultimo_envio).getTime() > Date.now() - 60_000) {
      return NextResponse.json(
        { ok: false, error: 'Espera al menos 60 segundos antes de pedir otro código.' },
        { status: 429 }
      );
    }

    const codigo = generarCodigoOtp();
    const expira = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    const { error: errorGuardado } = await supabase.from('recuperaciones_clave').upsert(
      {
        telefono,
        codigo_hash: hashOtp(codigo),
        expira,
        intentos: 0,
        ultimo_envio: new Date().toISOString(),
      },
      { onConflict: 'telefono' }
    );

    if (errorGuardado) {
      console.error('Error guardando recuperación:', errorGuardado.message);
      return NextResponse.json(
        { ok: false, error: 'No se pudo generar el código de recuperación.' },
        { status: 500 }
      );
    }

    const mensaje =
      '🔐 *MORDISCO - RECUPERACIÓN DE CONTRASEÑA*\n\n' +
      `Tu código temporal es: *${codigo}*\n\n` +
      'Vence en 5 minutos. Si no solicitaste este cambio, ignora este mensaje.';

    const envio = await enviarWhatsApp(telefono, mensaje);

    if (!envio.success) {
      if (process.env.NODE_ENV !== 'production') {
        return NextResponse.json({
          ok: true,
          delivery: 'debug',
          debugCode: codigo,
          warning: 'Evolution API no está configurada; el código se devuelve solo en desarrollo.',
        });
      }

      return NextResponse.json(
        {
          ok: false,
          error: envio.configured
            ? envio.error
            : 'El envío por WhatsApp no está configurado. Contacta a soporte.',
        },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true, delivery: 'evolution', message: MENSAJE_GENERICO });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'No se pudo procesar la solicitud.' },
      { status: 500 }
    );
  }
}
