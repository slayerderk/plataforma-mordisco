import type { SupabaseClient } from '@supabase/supabase-js';

export async function requireOfertanteSession(
  supabase: SupabaseClient,
  router: any,
  nextPath: string
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.is_anonymous) {
    router.replace(`/login?mode=register&next=${encodeURIComponent(nextPath)}`);
    throw new Error('Debes iniciar sesion como ofertante.');
  }

  return user;
}

// Verificar si el usuario actual es admin.
// Usa la RPC security definer que ya está en la base de datos.
export async function es_admin(supabase: SupabaseClient) {
  const { data } = await supabase.rpc('es_admin');
  return data === true;
}