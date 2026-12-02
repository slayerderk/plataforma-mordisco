import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { hashOtp } from '@/lib/otp';
import { telefonoE164 } from '@/lib/auth-telefono';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const telefono = telefonoE164(String(body.telefono || ''));
    const codigo = String(body.codigo || '').replace(/\D/g, '');
    const nuevaClave = String(body.nueva_clave || '');

    if (!telefono) {
      return NextResponse.json(
        { ok: false, error: 'Ingresa un número de celular peruano válido.' },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(codigo)) {
      return NextResponse.json(
        { ok: false, error: 'Ingresa el código de 6 dígitos.' },
        { status: 400 }
      );
    }

    if (nuevaClave.length < 6) {
      return NextResponse.json(
        { ok: false, error: 'La nueva contraseña debe tener al menos 6 caracteres.' },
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

    const { data: recuperacion, error: errorRecuperacion } = await supabase
      .from('recuperaciones_clave')
      .select('codigo_hash, expira, intentos')
      .eq('telefono', telefono)
      .maybeSingle();

    if (errorRecuperacion) {
      return NextResponse.json(
        { ok: false, error: 'No se pudo verificar el código.' },
        { status: 500 }
      );
    }

    if (!recuperacion) {
      return NextResponse.json(
        { ok: false, error: 'Solicita un código de recuperación primero.' },
        { status: 400 }
      );
    }

    if (recuperacion.intentos >= 5) {
      return NextResponse.json(
        { ok: false, error: 'Demasiados intentos. Solicita un nuevo código.' },
        { status: 429 }
      );
    }

    if (new Date(recuperacion.expira).getTime() < Date.now()) {
      return NextResponse.json(
        { ok: false, error: 'El código venció. Solicita uno nuevo.' },
        { status: 410 }
      );
    }

    if (recuperacion.codigo_hash !== hashOtp(codigo)) {
      await supabase
        .from('recuperaciones_clave')
        .update({ intentos: recuperacion.intentos + 1 })
        .eq('telefono', telefono);

      return NextResponse.json(
        { ok: false, error: 'El código es incorrecto. Revísalo e intenta de nuevo.' },
        { status: 400 }
      );
    }

    const { data: usuarios, error: errorUsuarios } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });

    const usuario = usuarios?.users?.find(
      (u) => (u.phone || '').replace(/\D/g, '') === telefono.replace(/\D/g, '')
    );

    if (errorUsuarios || !usuario) {
      return NextResponse.json(
        { ok: false, error: 'No se pudo encontrar la cuenta.' },
        { status: 404 }
      );
    }

    const { error: errorClave } = await supabase.auth.admin.updateUserById(usuario.id, {
      password: nuevaClave,
    });

    if (errorClave) {
      return NextResponse.json(
        { ok: false, error: 'No se pudo actualizar la contraseña.' },
        { status: 500 }
      );
    }

    // El código es de un solo uso.
    await supabase.from('recuperaciones_clave').delete().eq('telefono', telefono);

    return NextResponse.json({ ok: true, telefono });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'No se pudo cambiar la contraseña.' },
      { status: 500 }
    );
  }
}
