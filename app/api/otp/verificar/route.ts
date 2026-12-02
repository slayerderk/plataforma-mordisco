import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { hashOtp } from '@/lib/otp';
import { normalizarTelefonoPeru } from '@/lib/whatsapp';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const codigo = String(body.codigo || '').replace(/\D/g, '');

    if (!/^\d{6}$/.test(codigo)) {
      return NextResponse.json(
        { ok: false, error: 'Ingresa el código de 6 dígitos.' },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || user.is_anonymous) {
      return NextResponse.json(
        { ok: false, error: 'Debes iniciar sesión como ofertante antes de verificar el código.' },
        { status: 401 }
      );
    }

    const service = createServiceClient();
    if (!service) {
      return NextResponse.json(
        { ok: false, error: 'Falta SUPABASE_SERVICE_ROLE_KEY para actualizar el número de acceso.' },
        { status: 500 }
      );
    }

    const { data: perfil, error: perfilError } = await service
      .from('perfiles')
      .select('codigo_otp, otp_expira, otp_intentos, telefono, telefono_verificado')
      .eq('id', user.id)
      .maybeSingle();

    if (perfilError) {
      return NextResponse.json(
        { ok: false, error: 'No se pudo verificar el código.' },
        { status: 500 }
      );
    }

    if (!perfil) {
      return NextResponse.json(
        { ok: false, error: 'No se encontró tu perfil de ofertante.' },
        { status: 404 }
      );
    }

    if (Number(perfil.otp_intentos || 0) >= 5) {
      return NextResponse.json(
        { ok: false, error: 'Demasiados intentos. Solicita un nuevo código.' },
        { status: 429 }
      );
    }

    if (!perfil.otp_expira || new Date(perfil.otp_expira).getTime() < Date.now()) {
      return NextResponse.json(
        { ok: false, error: 'El código expiró. Solicita uno nuevo.' },
        { status: 410 }
      );
    }

    if (!perfil.codigo_otp || perfil.codigo_otp !== hashOtp(codigo)) {
      await service
        .from('perfiles')
        .update({ otp_intentos: Number(perfil.otp_intentos || 0) + 1 })
        .eq('id', user.id);

      return NextResponse.json(
        { ok: false, error: 'El código es incorrecto. Revísalo e intenta de nuevo.' },
        { status: 400 }
      );
    }

    const { data: authData } = await service.auth.admin.getUserById(user.id);
    const telefonoPendiente = normalizarTelefonoPeru(
      String(authData?.user?.user_metadata?.telefono_pendiente || '')
    );

    if (!/^51\d{9}$/.test(telefonoPendiente)) {
      return NextResponse.json(
        { ok: false, error: 'No hay un número pendiente de verificación. Solicita un nuevo código.' },
        { status: 400 }
      );
    }

    const { data: usuarios } = await service.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const telefonoOcupadoAuth = usuarios?.users?.some(
      (u) => u.id !== user.id && (u.phone || '').replace(/\D/g, '') === telefonoPendiente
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
      .eq('telefono', telefonoPendiente)
      .neq('id', user.id)
      .limit(1);

    if (perfilesConTelefono && perfilesConTelefono.length > 0) {
      return NextResponse.json(
        { ok: false, error: 'Ese número ya está asociado a otra cuenta.' },
        { status: 409 }
      );
    }

    const telefonoActual = (authData?.user?.phone || user.phone || '').replace(/\D/g, '');
    const debeActualizarAuth = telefonoPendiente !== telefonoActual;

    if (debeActualizarAuth) {
      const { error: authError } = await service.auth.admin.updateUserById(user.id, {
        phone: `+${telefonoPendiente}`,
        phone_confirm: true,
      });

      if (authError) {
        const enUso = /already|exists|registered|duplicate/i.test(authError.message);
        return NextResponse.json(
          {
            ok: false,
            error: enUso
              ? 'Ese número ya está asociado a otra cuenta.'
              : 'No se pudo actualizar tu número de acceso. Intenta nuevamente.',
          },
          { status: enUso ? 409 : 500 }
        );
      }
    }

    const { error: profileError } = await service
      .from('perfiles')
      .update({
        telefono: telefonoPendiente,
        telefono_verificado: true,
        codigo_otp: null,
        otp_expira: null,
        otp_intentos: 0,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);

    if (profileError) {
      if (debeActualizarAuth && telefonoActual) {
        await service.auth.admin.updateUserById(user.id, {
          phone: `+${telefonoActual}`,
          phone_confirm: true,
        });
      }

      return NextResponse.json(
        { ok: false, error: 'No se pudo guardar tu nuevo número. Intenta nuevamente.' },
        { status: 500 }
      );
    }

    await service.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...(authData?.user?.user_metadata || {}),
        telefono_pendiente: null,
      },
    });

    return NextResponse.json({ ok: true, telefono: telefonoPendiente });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'No se pudo procesar la verificación.' },
      { status: 500 }
    );
  }
}
