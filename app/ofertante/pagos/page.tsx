'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Loader2,
  ReceiptText,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatDate, formatPrice } from '@/lib/utils';
import { adEstaVencido, daysUntil, vigenciaLabel } from '@/lib/ofertante-utils';

type Filtro = 'todos' | 'pendiente' | 'aprobado' | 'rechazado';

const ESTADO_STYLE: Record<string, string> = {
  aprobado: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  rechazado: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
  pendiente: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
};

const ESTADO_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  aprobado: CheckCircle2,
  rechazado: XCircle,
  pendiente: Clock,
};

function estadoKey(estado?: string | null) {
  return estado === 'aprobado' || estado === 'rechazado' ? estado : 'pendiente';
}

function estadoLabel(estado?: string | null) {
  const key = estadoKey(estado);
  if (key === 'aprobado') return 'Aprobado';
  if (key === 'rechazado') return 'Rechazado';
  return 'Pendiente';
}

export default function OfertantePagosPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [anuncios, setAnuncios] = useState<any[]>([]);
  const [pagos, setPagos] = useState<any[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('todos');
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

      const { data: ads, error: adsError } = await supabase
        .from('anuncios')
        .select('id, titulo, activo, vigente_hasta, plan_id, plan:planes(nombre, precio)')
        .eq('usuario_id', user.id)
        .order('created_at', { ascending: false });

      if (adsError) {
        if (activo) {
          setError(adsError.message);
          setLoading(false);
        }
        return;
      }

      const ownAds = ads || [];

      if (ownAds.length > 0) {
        const { data: pagosData, error: pagosError } = await supabase
          .from('pagos')
          .select(
            '*, anuncio:anuncios(titulo), plan:planes(nombre, dias_duracion)'
          )
          .in(
            'anuncio_id',
            ownAds.map((ad) => ad.id)
          )
          .order('created_at', { ascending: false });

        if (pagosError) {
          if (activo) setError(pagosError.message);
        } else if (activo) {
          setPagos(pagosData || []);
        }
      }

      if (activo) {
        setAnuncios(ownAds);
        setLoading(false);
      }
    }

    cargar();

    return () => {
      activo = false;
    };
  }, [supabase]);

  const resumen = useMemo(() => {
    const aprobados = pagos.filter((pago) => pago.estado === 'aprobado');
    const pendientes = pagos.filter((pago) => estadoKey(pago.estado) === 'pendiente');
    const totalPagado = aprobados.reduce((total, pago) => total + Number(pago.monto_esperado || 0), 0);

    const proximos = anuncios
      .filter((ad) => ad.vigente_hasta && !adEstaVencido(ad))
      .sort(
        (a, b) =>
          new Date(a.vigente_hasta).getTime() - new Date(b.vigente_hasta).getTime()
      );

    const vencidos = anuncios.filter((ad) => adEstaVencido(ad));

    return {
      totalPagado,
      pendientes,
      aprobados: aprobados.length,
      proximo: proximos[0] || null,
      vencidos,
    };
  }, [anuncios, pagos]);

  const filtrados = useMemo(() => {
    if (filtro === 'todos') return pagos;
    return pagos.filter((pago) => estadoKey(pago.estado) === filtro);
  }, [pagos, filtro]);

  const anunciosPendientesPago = useMemo(() => {
    const conPagoAprobado = new Set(
      pagos.filter((pago) => pago.estado === 'aprobado').map((pago) => pago.anuncio_id)
    );
    const conPagoPendiente = new Set(
      pagos.filter((pago) => estadoKey(pago.estado) === 'pendiente').map((pago) => pago.anuncio_id)
    );

    return anuncios.filter(
      (ad) =>
        !ad.activo &&
        Number(ad.plan?.precio || 0) > 0 &&
        !conPagoAprobado.has(ad.id) &&
        !conPagoPendiente.has(ad.id)
    );
  }, [anuncios, pagos]);

  if (loading) {
    return (
      <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
        Cargando pagos y vigencias...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-white">Pagos y vigencia</h1>
        <p className="text-xs text-zinc-400 mt-1">
          Revisa tu historial de pagos, comprobantes y la fecha de vencimiento de cada anuncio.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-panel rounded-2xl border border-white/10 p-4">
          <span className="text-[11px] font-semibold text-zinc-400">Total aprobado</span>
          <p className="text-2xl font-extrabold text-white mt-1">{formatPrice(resumen.totalPagado)}</p>
        </div>
        <div className="glass-panel rounded-2xl border border-white/10 p-4">
          <span className="text-[11px] font-semibold text-zinc-400">Pagos aprobados</span>
          <p className="text-2xl font-extrabold text-emerald-400 mt-1">{resumen.aprobados}</p>
        </div>
        <div className="glass-panel rounded-2xl border border-white/10 p-4">
          <span className="text-[11px] font-semibold text-zinc-400">Pagos pendientes</span>
          <p className="text-2xl font-extrabold text-amber-400 mt-1">{resumen.pendientes.length}</p>
        </div>
        <div className="glass-panel rounded-2xl border border-white/10 p-4">
          <span className="text-[11px] font-semibold text-zinc-400">Próximo vencimiento</span>
          <p className="text-sm font-extrabold text-white mt-2">
            {resumen.proximo ? vigenciaLabel(resumen.proximo.vigente_hasta) : 'Sin anuncios activos'}
          </p>
          {resumen.proximo && (
            <p className="text-[10px] text-zinc-500 mt-1 truncate">{resumen.proximo.titulo}</p>
          )}
        </div>
      </div>

      {anunciosPendientesPago.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="flex items-center gap-2 text-amber-300 font-bold text-xs mb-2">
            <AlertTriangle className="w-4 h-4" />
            Anuncios esperando pago
          </div>
          <div className="flex flex-col gap-2">
            {anunciosPendientesPago.map((ad) => (
              <div
                key={ad.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-dark-900/60 border border-white/5 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{ad.titulo}</p>
                  <p className="text-[10px] text-zinc-500">
                    Plan {ad.plan?.nombre || 'de pago'} · {formatPrice(Number(ad.plan?.precio || 0))}
                  </p>
                </div>
                <Link
                  href={`/pago/${ad.id}?plan=${ad.plan_id}`}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold whitespace-nowrap"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  Pagar ahora
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {resumen.vencidos.length > 0 && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
          <div className="flex items-center gap-2 text-rose-300 font-bold text-xs mb-2">
            <CalendarClock className="w-4 h-4" />
            Anuncios vencidos
          </div>
          <div className="flex flex-col gap-2">
            {resumen.vencidos.map((ad) => (
              <div
                key={ad.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-dark-900/60 border border-white/5 px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{ad.titulo}</p>
                  <p className="text-[10px] text-zinc-500">
                    Venció el {formatDate(ad.vigente_hasta)} · {ad.plan?.nombre || 'Sin plan'}
                  </p>
                </div>
                <Link
                  href={`/pago/${ad.id}?plan=${ad.plan_id}`}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Renovar
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['todos', 'Todos'],
            ['pendiente', 'Pendientes'],
            ['aprobado', 'Aprobados'],
            ['rechazado', 'Rechazados'],
          ] as Array<[Filtro, string]>
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFiltro(value)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-colors ${
              filtro === value
                ? 'bg-brand-600 border-brand-500 text-white'
                : 'bg-dark-900 border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtrados.length === 0 ? (
        <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center">
          <ReceiptText className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
          <p className="text-sm font-semibold text-white mb-1">No hay pagos en esta categoría</p>
          <p className="text-xs text-zinc-400">
            Cuando pagues un plan, tu comprobante y estado aparecerán aquí.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtrados.map((pago) => {
            const key = estadoKey(pago.estado);
            const Icon = ESTADO_ICON[key] || Clock;
            const ad = anuncios.find((item) => item.id === pago.anuncio_id);
            const dias = daysUntil(ad?.vigente_hasta);
            const porVencer = dias !== null && dias >= 0 && dias <= 3;

            return (
              <div key={pago.id} className="glass-panel rounded-2xl border border-white/10 p-4 md:p-5">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h2 className="text-sm font-bold text-white truncate">
                        {pago.anuncio?.titulo || ad?.titulo || 'Anuncio'}
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          ESTADO_STYLE[key]
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        {estadoLabel(pago.estado)}
                      </span>
                      {pago.cupon_id && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-300 border border-brand-500/30">
                          Cupón
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-zinc-400">
                      {pago.plan?.nombre || 'Plan'} · {formatPrice(Number(pago.monto_esperado || 0))} ·{' '}
                      {String(pago.metodo || 'yape').toUpperCase()}
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-1">
                      Registrado: {formatDate(pago.created_at)}
                      {pago.fecha_aprobacion
                        ? ` · Aprobado: ${formatDate(pago.fecha_aprobacion)}`
                        : ''}
                    </p>
                    {ad && (
                      <p className="text-[10px] text-zinc-500 mt-1 flex items-center gap-1">
                        <CalendarClock className="w-3 h-3" />
                        {vigenciaLabel(ad.vigente_hasta)}
                        {porVencer && (
                          <span className="ml-1 text-sky-300 font-semibold">· Renueva pronto</span>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    {pago.comprobante_url && pago.comprobante_url !== 'cupon-100' && (
                      <a
                        href={pago.comprobante_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Comprobante
                      </a>
                    )}

                    {key === 'pendiente' && (
                      <Link
                        href={`/pago/${pago.anuncio_id}?plan=${pago.plan_id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        Completar pago
                      </Link>
                    )}

                    {ad && !ad.activo && adEstaVencido(ad) && (
                      <Link
                        href={`/pago/${ad.id}?plan=${ad.plan_id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Renovar
                      </Link>
                    )}
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-white/5 flex items-center justify-between text-[10px] text-zinc-500">
                  <span className="font-mono">Pago #{String(pago.id).substring(0, 8)}</span>
                  <span>
                    {pago.origen_aprobacion === 'cupon_100' ||
                    (pago.cupon_id && Number(pago.monto_esperado || 0) === 0)
                      ? 'Activado con cupón 100%'
                      : pago.origen_aprobacion === 'automatico'
                        ? 'Aprobación automática'
                        : 'Revisión manual'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
