'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Eye,
  Heart,
  Loader2,
  MessageCircle,
  MousePointerClick,
  Store,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatDate, formatPrice } from '@/lib/utils';
import { adEstaVencido, daysUntil, precioPlan, vigenciaLabel } from '@/lib/ofertante-utils';

export default function OfertanteResumenPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [perfil, setPerfil] = useState<any>(null);
  const [anuncios, setAnuncios] = useState<any[]>([]);
  const [pagos, setPagos] = useState<any[]>([]);
  const [visitas, setVisitas] = useState<any[]>([]);

  useEffect(() => {
    let activo = true;

    async function cargar() {
      setLoading(true);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || user.is_anonymous) {
        if (activo) setLoading(false);
        return;
      }

      const [perfilRes, adsRes] = await Promise.all([
        supabase
          .from('perfiles')
          .select('nombre_comercial, telefono, telefono_verificado, created_at')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('anuncios')
          .select('*, plan:planes(nombre, precio, dias_duracion, es_destacado), distrito:distritos(name)')
          .eq('usuario_id', user.id)
          .order('created_at', { ascending: false }),
      ]);

      if (!activo) return;

      const ownAds = adsRes.data || [];
      setPerfil(perfilRes.data);
      setAnuncios(ownAds);

      if (ownAds.length > 0) {
        const ids = ownAds.map((ad: any) => ad.id);
        const [pagosRes, visitasRes] = await Promise.all([
          supabase
            .from('pagos')
            .select('*, plan:planes(nombre, precio), anuncio:anuncios(titulo)')
            .in('anuncio_id', ids)
            .order('created_at', { ascending: false }),
          supabase.rpc('listar_visitas_ofertante', { p_limite: 200 }),
        ]);

        if (activo) {
          setPagos(pagosRes.data || []);
          setVisitas(visitasRes.data || []);
        }
      }

      if (activo) setLoading(false);
    }

    cargar();

    return () => {
      activo = false;
    };
  }, [supabase]);

  const resumen = useMemo(() => {
    const approved = new Set(
      pagos.filter((pago) => pago.estado === 'aprobado').map((pago) => pago.anuncio_id)
    );

    const activos = anuncios.filter((ad) => ad.activo && !adEstaVencido(ad));
    const vencidos = anuncios.filter((ad) => adEstaVencido(ad));
    const pendientesPago = anuncios.filter(
      (ad) => !ad.activo && precioPlan(ad.plan) > 0 && !approved.has(ad.id)
    );
    const porVencer = activos.filter((ad) => {
      const dias = daysUntil(ad.vigente_hasta);
      return dias !== null && dias >= 0 && dias <= 3;
    });

    return {
      activos,
      vencidos,
      pendientesPago,
      porVencer,
      vistas: anuncios.reduce((total, ad) => total + Number(ad.total_vistas || 0), 0),
      likes: anuncios.reduce((total, ad) => total + Number(ad.total_likes || 0), 0),
      clics:
        anuncios.reduce((total, ad) => total + Number(ad.total_clics_whatsapp || 0), 0) +
        anuncios.reduce((total, ad) => total + Number(ad.total_clics_telegram || 0), 0),
      visitasRecientes: visitas.length,
    };
  }, [anuncios, pagos, visitas]);

  if (loading) {
    return (
      <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
        Cargando tu panel...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-brand-400 mb-1">
            Panel de ofertante
          </p>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white">
            Hola, {perfil?.nombre_comercial || 'Ofertante'}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Revisa el estado de tus anuncios, pagos y vigencia desde un solo lugar.
          </p>
        </div>

        <Link
          href="/ofertante/anuncios"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white text-xs font-bold border border-white/10 transition-colors self-start"
        >
          Gestionar anuncios
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Alertas importantes */}
      {(resumen.pendientesPago.length > 0 ||
        resumen.porVencer.length > 0 ||
        resumen.vencidos.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {resumen.pendientesPago.length > 0 && (
            <Link
              href="/ofertante/pagos"
              className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 hover:bg-amber-500/10 transition-colors"
            >
              <div className="flex items-center gap-2 text-amber-300 font-bold text-xs mb-1">
                <CreditCard className="w-4 h-4" />
                Pago pendiente
              </div>
              <p className="text-2xl font-extrabold text-white">{resumen.pendientesPago.length}</p>
              <p className="text-[11px] text-amber-200/80 mt-1">
                Anuncio(s) esperando activación. Completa el pago para publicarlos.
              </p>
            </Link>
          )}

          {resumen.porVencer.length > 0 && (
            <Link
              href="/ofertante/pagos"
              className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4 hover:bg-sky-500/10 transition-colors"
            >
              <div className="flex items-center gap-2 text-sky-300 font-bold text-xs mb-1">
                <CalendarClock className="w-4 h-4" />
                Por vencer
              </div>
              <p className="text-2xl font-extrabold text-white">{resumen.porVencer.length}</p>
              <p className="text-[11px] text-sky-200/80 mt-1">
                Vencen en los próximos 3 días. Renuévalos para no perder visibilidad.
              </p>
            </Link>
          )}

          {resumen.vencidos.length > 0 && (
            <Link
              href="/ofertante/pagos"
              className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4 hover:bg-rose-500/10 transition-colors"
            >
              <div className="flex items-center gap-2 text-rose-300 font-bold text-xs mb-1">
                <AlertTriangle className="w-4 h-4" />
                Vencidos
              </div>
              <p className="text-2xl font-extrabold text-white">{resumen.vencidos.length}</p>
              <p className="text-[11px] text-rose-200/80 mt-1">
                Ya no aparecen en el catálogo. Renueva el plan para reactivarlos.
              </p>
            </Link>
          )}
        </div>
      )}

      {/* Métricas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Anuncios activos', value: resumen.activos.length, icon: Store, tone: 'text-emerald-400' },
          { label: 'Vistas totales', value: resumen.vistas, icon: Eye, tone: 'text-sky-400' },
          { label: 'Likes', value: resumen.likes, icon: Heart, tone: 'text-rose-400' },
          { label: 'Clics de contacto', value: resumen.clics, icon: MousePointerClick, tone: 'text-amber-400' },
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

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Anuncios recientes */}
        <div className="glass-panel rounded-2xl border border-white/10 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-brand-400" />
              Tus anuncios
            </h2>
            <Link href="/ofertante/anuncios" className="text-[11px] font-semibold text-brand-400 hover:text-brand-300">
              Ver todos
            </Link>
          </div>

          {anuncios.length === 0 ? (
            <div className="text-center py-8">
              <Store className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
              <p className="text-xs text-zinc-400 mb-3">Aún no tienes anuncios publicados.</p>
              <Link
                href="/publicar"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold"
              >
                Publicar mi primer anuncio
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {anuncios.slice(0, 4).map((ad) => {
                const vencido = adEstaVencido(ad);
                const pendiente = resumen.pendientesPago.some((item) => item.id === ad.id);
                return (
                  <Link
                    key={ad.id}
                    href={pendiente ? `/pago/${ad.id}?plan=${ad.plan_id}` : `/anuncio/${ad.id}`}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-dark-900/60 border border-white/5 hover:border-white/15 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{ad.titulo}</p>
                      <p className="text-[10px] text-zinc-500 mt-0.5">
                        {ad.plan?.nombre || 'Sin plan'} · {ad.distrito?.name || 'Virtual'} ·{' '}
                        {vigenciaLabel(ad.vigente_hasta)}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-1 rounded-full border whitespace-nowrap ${
                        pendiente
                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                          : vencido
                            ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                            : ad.activo
                              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                              : 'bg-white/5 text-zinc-400 border-white/10'
                      }`}
                    >
                      {pendiente ? 'Pagar' : vencido ? 'Vencido' : ad.activo ? 'Activo' : 'Pausado'}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Pagos recientes */}
        <div className="glass-panel rounded-2xl border border-white/10 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-400" />
              Últimos pagos
            </h2>
            <Link href="/ofertante/pagos" className="text-[11px] font-semibold text-brand-400 hover:text-brand-300">
              Ver historial
            </Link>
          </div>

          {pagos.length === 0 ? (
            <div className="text-center py-8">
              <CreditCard className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
              <p className="text-xs text-zinc-400">Todavía no registras pagos.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {pagos.slice(0, 4).map((pago) => (
                <div
                  key={pago.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-dark-900/60 border border-white/5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {pago.anuncio?.titulo || 'Anuncio'}
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      {pago.plan?.nombre || 'Plan'} · {formatDate(pago.created_at)}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-xs font-bold text-white">{formatPrice(Number(pago.monto_esperado || 0))}</p>
                    <span
                      className={`text-[10px] font-bold ${
                        pago.estado === 'aprobado'
                          ? 'text-emerald-400'
                          : pago.estado === 'rechazado'
                            ? 'text-rose-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {pago.estado === 'aprobado' ? 'Aprobado' : pago.estado === 'rechazado' ? 'Rechazado' : 'Pendiente'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Actividad reciente */}
      <div className="glass-panel rounded-2xl border border-white/10 p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-sky-400" />
            Actividad reciente
          </h2>
          <span className="text-[11px] text-zinc-500">{resumen.visitasRecientes} visitas registradas</span>
        </div>

        {visitas.length === 0 ? (
          <p className="text-xs text-zinc-500">Cuando alguien vea tus anuncios, aparecerá aquí.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {visitas.slice(0, 6).map((visita) => (
              <div
                key={visita.id}
                className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-dark-900/60 border border-white/5"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-zinc-200 truncate">
                    {visita.anuncio_titulo || 'Anuncio'}
                  </p>
                  <p className="text-[10px] text-zinc-500">
                    {visita.visitante_nombre || 'Invitado'} · {formatDate(visita.created_at)}
                  </p>
                </div>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
