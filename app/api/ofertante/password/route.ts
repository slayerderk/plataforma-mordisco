import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const actual = String(body?.actual || '');
    const nueva = String(body?.nueva || '');

    if (nueva.length < 8) {
      return NextResponse.json(
        { ok: false, error: 'La nueva contraseña debe tener al menos 8 caracteres.' },
        { status: 400 }
      );
    }

    if (actual === nueva) {
      return NextResponse.json(
        { ok: false, error: 'La nueva contraseña debe ser diferente a la actual.' },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || user.is_anonymous) {
      return NextResponse.json({ ok: false, error: 'No autenticado.' }, { status: 401 });
    }

    const service = createServiceClient();
    if (!service) {
      return NextResponse.json(
        { ok: false, error: 'Falta SUPABASE_SERVICE_ROLE_KEY.' },
        { status: 500 }
      );
    }

    const { data: authUser, error: userError } = await service.auth.admin.getUserById(user.id);

    if (userError || !authUser?.user) {
      return NextResponse.json(
        { ok: false, error: 'No se pudo validar tu cuenta.' },
        { status: 500 }
      );
    }

    const telefono = authUser.user.phone;
    const correo = authUser.user.email;

    if (!telefono && !correo) {
      return NextResponse.json(
        { ok: false, error: 'Tu cuenta no tiene un método de acceso válido.' },
        { status: 400 }
      );
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || !anonKey) {
      return NextResponse.json(
        { ok: false, error: 'Faltan variables de configuración de Supabase.' },
        { status: 500 }
      );
    }

    const verificador = createSupabaseClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { error: credencialError } = telefono
      ? await verificador.auth.signInWithPassword({ phone: telefono, password: actual })
      : await verificador.auth.signInWithPassword({ email: correo!, password: actual });

    if (credencialError) {
      return NextResponse.json(
        { ok: false, error: 'La contraseña actual es incorrecta.' },
        { status: 400 }
      );
    }

    const { error: updateError } = await service.auth.admin.updateUserById(user.id, {
      password: nueva,
    });

    if (updateError) {
      return NextResponse.json(
        { ok: false, error: 'No se pudo actualizar la contraseña: ' + updateError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'No se pudo cambiar la contraseña.' },
      { status: 500 }
    );
  }
}
