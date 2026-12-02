import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import DashboardNav from '@/components/ofertante/DashboardNav';

export default async function OfertanteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.is_anonymous) {
    redirect('/login?mode=register&next=/ofertante');
  }

  const { data: perfil } = await supabase
    .from('perfiles')
    .select('nombre_comercial, telefono, telefono_verificado, rol')
    .eq('id', user.id)
    .maybeSingle();

  if (perfil?.rol === 'inactivo') {
    redirect('/login?error=cuenta_inactiva');
  }

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-6 lg:gap-8 items-start">
        <DashboardNav
          nombre={perfil?.nombre_comercial || 'Ofertante'}
          telefono={perfil?.telefono || user.phone?.replace('+', '') || ''}
          verificado={Boolean(perfil?.telefono_verificado)}
        />
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
