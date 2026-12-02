'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  CreditCard,
  Eye,
  Home,
  LogOut,
  MessageCircle,
  PlusCircle,
  ShieldCheck,
  Store,
  UserRound,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const ITEMS = [
  { href: '/ofertante', label: 'Resumen', icon: BarChart3, exact: true },
  { href: '/ofertante/anuncios', label: 'Mis anuncios', icon: Store },
  { href: '/ofertante/pagos', label: 'Pagos y vigencia', icon: CreditCard },
  { href: '/ofertante/visitas', label: 'Visitas', icon: Eye },
  { href: '/ofertante/comentarios', label: 'Comentarios', icon: MessageCircle },
  { href: '/ofertante/perfil', label: 'Mi perfil', icon: UserRound },
];

export default function DashboardNav({
  nombre,
  telefono,
  verificado,
}: {
  nombre: string;
  telefono: string;
  verificado: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  const logout = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  };

  return (
    <aside className="lg:sticky lg:top-24 self-start">
      <div className="glass-panel rounded-2xl border border-white/10 p-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-brand-600 to-rose-500 flex items-center justify-center text-white font-extrabold text-lg flex-shrink-0">
            {(nombre || 'M').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{nombre || 'Mi cuenta'}</p>
            <p className="text-[11px] text-zinc-400 truncate">{telefono || 'Sin celular'}</p>
            <span
              className={`inline-flex items-center gap-1 mt-1 text-[10px] font-semibold ${
                verificado ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              {verificado ? 'WhatsApp verificado' : 'WhatsApp pendiente'}
            </span>
          </div>
        </div>
      </div>

      <nav className="glass-panel rounded-2xl border border-white/10 p-2 flex lg:flex-col gap-1 overflow-x-auto">
        {ITEMS.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-600/20'
                  : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-4 flex flex-col gap-2">
        <Link
          href="/publicar"
          className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-brand-600 to-rose-600 hover:from-brand-500 hover:to-rose-500 text-white text-xs font-bold shadow-lg shadow-brand-600/20 transition-all"
        >
          <PlusCircle className="w-4 h-4" />
          Publicar nuevo anuncio
        </Link>
        <Link
          href="/"
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-semibold transition-colors"
        >
          <Home className="w-4 h-4" />
          Volver al sitio
        </Link>
        <button
          type="button"
          onClick={logout}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Cerrar sesión
        </button>
      </div>
    </aside>
  );
}
