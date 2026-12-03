import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { enviarWhatsApp } from '@/lib/whatsapp-server';
import { generarCodigoOtp, hashOtp } from '@/lib/otp';
import { normalizarTelefonoPeru } from '@/lib/whatsapp';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const telefono = normalizarTelefonoPeru(String(body.telefono || ''));
    const nombre = String(body.nombre || '').trim().slice(0, 120);

    if (!/^51\d{9}$/.test(telefono)) {
      return NextResponse.json(
        { ok: false, error: 'Ingresa un número de WhatsApp válido.' },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || user.is_anonymous) {
      return NextResponse.json(
        { ok: false, error: 'Debes iniciar sesión como ofertante antes de solicitar el código.' },
        { status: 401 }
      );
    }

    const service = createServiceClient();
    if (!service) {
      return NextResponse.json(
        { ok: false, error: 'Falta SUPABASE_SERVICE_ROLE_KEY para gestionar la verificación.' },
        { status: 500 }
      );
    }

    const { data: perfil } = await service
      .from('perfiles')
      .select('nombre_comercial, telefono, telefono_verificado, otp_ultimo_envio')
      .eq('id', user.id)
      .maybeSingle();

    const ultimoEnvio = perfil?.otp_ultimo_envio
      ? new Date(perfil.otp_ultimo_envio).getTime()
      : 0;

    if (ultimoEnvio && Date.now() - ultimoEnvio < 60 * 1000) {
      return NextResponse.json(
        { ok: false, error: 'Espera al menos 60 segundos antes de pedir otro código.' },
        { status: 429 }
      );
    }

    // El celular también es el usuario de login: no permitir números de otra cuenta.
    const { data: usuarios } = await service.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const telefonoOcupadoAuth = usuarios?.users?.some(
      (u) => u.id !== user.id && (u.phone || '').replace(/\D/g, '') === telefono
    );

    if (telefonoOcupadoAuth) {
      return NextResponse.json(
        { ok: false, error: 'Ese número ya está asociado a otra cuenta.' },
        { status: 409 }
      );
    }

    const { data: perfilesConTelefono } = await service
      .from('perfiles')
      .select('id')
      .eq('telefono', telefono)
      .neq('id', user.id)
      .limit(1);

    if (perfilesConTelefono && perfilesConTelefono.length > 0) {
      return NextResponse.json(
        { ok: false, error: 'Ese número ya está asociado a otra cuenta.' },
        { status: 409 }
      );
    }

    const codigo = generarCodigoOtp();
    const codigoHash = hashOtp(codigo);
    const expira = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    const { error: profileError } = await service.from('perfiles').upsert(
      {
        id: user.id,
        nombre_comercial:
          perfil?.nombre_comercial || nombre || 'Ofertante Mordisco',
        telefono: perfil?.telefono || telefono,
        telefono_verificado: Boolean(perfil?.telefono_verificado),
        ...(perfil ? {} : { publico_objetivo: 'hombres' }),
        codigo_otp: codigoHash,
        otp_expira: expira,
        otp_intentos: 0,
        otp_ultimo_envio: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (profileError) {
      console.error('OTP perfil update error:', profileError.message);
      return NextResponse.json(
        { ok: false, error: 'No se pudo generar el código de verificación.' },
        { status: 500 }
      );
    }

    const { data: authUser } = await service.auth.admin.getUserById(user.id);
    const metadata = {
      ...(authUser?.user?.user_metadata || {}),
      telefono_pendiente: telefono,
    };

    const { error: authError } = await service.auth.admin.updateUserById(user.id, {
      user_metadata: metadata,
    });

    if (authError) {
      console.error('OTP metadata update error:', authError.message);
      return NextResponse.json(
        { ok: false, error: 'No se pudo iniciar la verificación del celular.' },
        { status: 500 }
      );
    }

    const mensaje =
      '🔐 *MORDISCO - VERIFICACIÓN DE WHATSAPP*\n\n' +
      `Tu código de seguridad es: *${codigo}*\n\n` +
      'Vence en 5 minutos. Si no solicitaste este código, ignora este mensaje.';

    const envio = await enviarWhatsApp(telefono, mensaje);

    if (!envio.success) {
      if (process.env.NODE_ENV !== 'production') {
        return NextResponse.json({
          ok: true,
          delivery: 'debug',
          debugCode: codigo,
          warning:
            'Evolution API no está configurada; se devolvió el código solo porque estás en desarrollo.',
        });
      }

      return NextResponse.json(
        {
          ok: false,
          error: envio.configured
            ? envio.error
            : 'El envío automático de OTP no está configurado. Contacta a soporte.',
        },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true, delivery: 'evolution' });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'No se pudo procesar la solicitud de verificación.' },
      { status: 500 }
    );
  }
}
