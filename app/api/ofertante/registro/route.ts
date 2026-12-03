import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { telefonoE164 } from '@/lib/auth-telefono';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const telefono = telefonoE164(String(body?.telefono || ''));
    const password = String(body?.password || '');
    const nombreComercial = String(body?.nombre_comercial || '').trim();
    const publicoObjetivo = body?.publico_objetivo === 'mujeres' ? 'mujeres' : 'hombres';

    if (!telefono) {
      return NextResponse.json(
        { ok: false, error: 'Ingresa un número de celular peruano válido (9 dígitos).' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' },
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

    const { data, error } = await supabase.auth.admin.createUser({
      phone: telefono,
      password,
      phone_confirm: true,
      user_metadata: {
        nombre_comercial: nombreComercial || 'Ofertante Mordisco',
      },
    });

    if (error || !data.user) {
      const message = error?.message || 'No se pudo crear la cuenta.';
      const yaExiste = /already|exists|registered|duplicate/i.test(message);

      return NextResponse.json(
        {
          ok: false,
          error: yaExiste
            ? 'Ese número ya tiene una cuenta. Inicia sesión o recupera tu contraseña.'
            : message,
        },
        { status: yaExiste ? 409 : 400 }
      );
    }

    // El perfil público se crea junto con la cuenta; el OTP de WhatsApp lo actualiza luego.
    const { error: errorPerfil } = await supabase.from('perfiles').upsert(
      {
        id: data.user.id,
        nombre_comercial: nombreComercial || 'Ofertante Mordisco',
        telefono: telefono.replace('+', ''),
        telefono_verificado: false,
        publico_objetivo: publicoObjetivo,
      },
      { onConflict: 'id' }
    );

    if (errorPerfil) {
      console.error('Error creando perfil:', errorPerfil.message);
    }

    return NextResponse.json({ ok: true, userId: data.user.id, telefono });
  } catch {
    return NextResponse.json({ ok: false, error: 'Error inesperado en el registro.' }, { status: 500 });
  }
}
