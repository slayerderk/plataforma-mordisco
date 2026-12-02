'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Eye, Loader2, MousePointerClick, TrendingUp, UserRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatDate } from '@/lib/utils';

export default function OfertanteVisitasPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [anuncios, setAnuncios] = useState<any[]>([]);
  const [visitas, setVisitas] = useState<any[]>([]);
  const [anuncioFiltro, setAnuncioFiltro] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let activo = true;

    async function cargar() {
      setLoading(true);
      setError('');

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || user.is_anonymous) {
        if (activo) setLoading(false);
        return;
      }

      const adsRes = await supabase
        .from('anuncios')
        .select('id, titulo, total_vistas, total_likes, total_clics_whatsapp, total_clics_telegram')
        .eq('usuario_id', user.id)
        .order('created_at', { ascending: false });

      if (!activo) return;

      if (adsRes.error) {
        setError(adsRes.error.message);
        setLoading(false);
        return;
      }

      const ownAds = adsRes.data || [];
      setAnuncios(ownAds);

      if (ownAds.length === 0) {
        setVisitas([]);
        setLoading(false);
        return;
      }

      const visitasRes = await supabase
        .from('anuncio_visitas')
        .select(
          'id, anuncio_id, visitante_id, created_at, anuncio:anuncios(titulo), visitante:perfiles!anuncio_visitas_visitante_id_fkey(nombre_comercial)'
        )
        .in(
          'anuncio_id',
          ownAds.map((ad) => ad.id)
        )
        .order('created_at', { ascending: false })
        .limit(500);

      if (!activo) return;

      if (visitasRes.error) {
        setError(visitasRes.error.message);
      } else {
        setVisitas(
          (visitasRes.data || []).map((visita: any) => ({
            ...visita,
            anuncio_titulo: visita.anuncio?.titulo || 'Anuncio',
            visitante_nombre: visita.visitante?.nombre_comercial || 'Invitado',
          }))
        );
      }

      setLoading(false);
    }

    cargar();

    return () => {
      activo = false;
    };
  }, [supabase]);

  const totales = useMemo(
    () => ({
      vistas: anuncios.reduce((total, ad) => total + Number(ad.total_vistas || 0), 0),
      likes: anuncios.reduce((total, ad) => total + Number(ad.total_likes || 0), 0),
      clics:
        anuncios.reduce((total, ad) => total + Number(ad.total_clics_whatsapp || 0), 0) +
        anuncios.reduce((total, ad) => total + Number(ad.total_clics_telegram || 0), 0),
      visitasRegistradas: visitas.length,
    }),
    [anuncios, visitas]
  );

  const porAnuncio = useMemo(() => {
    const map = new Map<string, { titulo: string; total: number }>();
    for (const visita of visitas) {
      const current = map.get(visita.anuncio_id) || {
        titulo: visita.anuncio_titulo || 'Anuncio',
        total: 0,
      };
      current.total += 1;
      map.set(visita.anuncio_id, current);
    }

    return Array.from(map.entries())
      .map(([id, value]) => ({ id, ...value }))
      .sort((a, b) => b.total - a.total);
  }, [visitas]);

  const filtradas = useMemo(
    () => (anuncioFiltro ? visitas.filter((visita) => visita.anuncio_id === anuncioFiltro) : visitas),
    [anuncioFiltro, visitas]
  );

  if (loading) {
    return (
      <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
        Cargando visitas...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-white">Visitas</h1>
        <p className="text-xs text-zinc-400 mt-1">
          Mira quién está viendo tus anuncios y qué tanto interactúan con tu contacto.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Vistas acumuladas', value: totales.vistas, icon: Eye, tone: 'text-sky-400' },
          { label: 'Visitas registradas', value: totales.visitasRegistradas, icon: UserRound, tone: 'text-brand-400' },
          { label: 'Likes', value: totales.likes, icon: TrendingUp, tone: 'text-rose-400' },
          { label: 'Clics de contacto', value: totales.clics, icon: MousePointerClick, tone: 'text-amber-400' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="glass-panel rounded-2xl border border-white/10 p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold text-zinc-400">{item.label}</span>
                <Icon className={`w-4 h-4 ${item.tone}`} />
              </div>
              <p className="text-2xl font-extrabold text-white">{item.value}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-5">
        <div className="glass-panel rounded-2xl border border-white/10 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <h2 className="text-sm font-bold text-white">Detalle de visitas</h2>
            <select
              value={anuncioFiltro}
              onChange={(event) => setAnuncioFiltro(event.target.value)}
              className="bg-dark-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-500"
            >
              <option value="">Todos mis anuncios</option>
              {anuncios.map((ad) => (
                <option key={ad.id} value={ad.id}>
                  {ad.titulo}
                </option>
              ))}
            </select>
          </div>

          {filtradas.length === 0 ? (
            <div className="text-center py-10">
              <Eye className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
              <p className="text-xs text-zinc-400">
                Aún no hay visitas registradas para este filtro.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-zinc-500 border-b border-white/10">
                    <th className="py-2 pr-3 font-bold">Anuncio</th>
                    <th className="py-2 pr-3 font-bold">Visitante</th>
                    <th className="py-2 font-bold">Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {filtradas.slice(0, 100).map((visita) => (
                    <tr key={visita.id} className="border-b border-white/5 last:border-0">
                      <td className="py-2.5 pr-3 text-xs text-zinc-200 max-w-[240px] truncate">
                        {visita.anuncio_titulo || 'Anuncio'}
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-zinc-400">
                        {visita.visitante_nombre || 'Invitado'}
                      </td>
                      <td className="py-2.5 text-[11px] text-zinc-500 whitespace-nowrap">
                        {formatDate(visita.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtradas.length > 100 && (
                <p className="text-[10px] text-zinc-500 mt-3">
                  Mostrando las 100 visitas más recientes de {filtradas.length}.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl border border-white/10 p-5">
          <h2 className="text-sm font-bold text-white mb-4">Visitas por anuncio</h2>

          {porAnuncio.length === 0 ? (
            <p className="text-xs text-zinc-500">Todavía no hay datos para mostrar.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {porAnuncio.slice(0, 8).map((item) => {
                const max = porAnuncio[0]?.total || 1;
                const porcentaje = Math.max(6, Math.round((item.total / max) * 100));

                return (
                  <div key={item.id}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] text-zinc-300 truncate">{item.titulo}</span>
                      <span className="text-[11px] font-bold text-white">{item.total}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-dark-900 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-brand-500 to-rose-500"
                        style={{ width: `${porcentaje}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <Link
            href="/ofertante/anuncios"
            className="mt-5 inline-flex w-full items-center justify-center px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 transition-colors"
          >
            Gestionar mis anuncios
          </Link>
        </div>
      </div>
    </div>
  );
}
