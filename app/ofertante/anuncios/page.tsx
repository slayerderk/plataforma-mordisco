'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CreditCard,
  Edit3,
  ExternalLink,
  Eye,
  Heart,
  Loader2,
  MapPin,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import MudarUbicacionModal from '@/components/MudarUbicacionModal';
import { formatDate } from '@/lib/utils';
import {
  adEstaVencido,
  daysUntil,
  diasParaRepublicar,
  fechaHabilitadaRepublicar,
  precioPlan,
  vigenciaLabel,
} from '@/lib/ofertante-utils';

export default function OfertanteAnunciosPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [anuncios, setAnuncios] = useState<any[]>([]);
  const [pagos, setPagos] = useState<any[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [userId, setUserId] = useState('');
  const [diasEsperaRepublicar, setDiasEsperaRepublicar] = useState(0);
  const [mudarAd, setMudarAd] = useState<any | null>(null);

  const cargar = async () => {
    setLoading(true);
    setError('');

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || user.is_anonymous) {
      setLoading(false);
      return;
    }

    setUserId(user.id);

    const [adsRes, configRes] = await Promise.all([
      supabase
        .from('anuncios')
        .select(
          '*, plan:planes(nombre, precio, dias_duracion, es_destacado), distrito:distritos(name, provincia:provincias(name, departamento:departamentos(name)))'
        )
        .eq('usuario_id', user.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('configuracion_admin')
        .select('dias_espera_republicar')
        .eq('id', 1)
        .maybeSingle(),
    ]);

    const { data: ads, error: adsError } = adsRes;

    if (configRes.data) {
      setDiasEsperaRepublicar(
        Math.max(0, Number(configRes.data.dias_espera_republicar) || 0)
      );
    }

    if (adsError) {
      setError(adsError.message);
      setLoading(false);
      return;
    }

    const ownAds = ads || [];
    setAnuncios(ownAds);

    if (ownAds.length > 0) {
      const { data: paymentRows } = await supabase
        .from('pagos')
        .select('anuncio_id, estado, created_at')
        .in(
          'anuncio_id',
          ownAds.map((ad: any) => ad.id)
        )
        .order('created_at', { ascending: false });

      setPagos(paymentRows || []);
    } else {
      setPagos([]);
    }

    setLoading(false);
  };

  useEffect(() => {
    // Mostrar aviso de la acción anterior (ej. anuncio actualizado).
    try {
      const flash = window.sessionStorage.getItem('mordisco_flash');
      if (flash) {
        setMessage(flash);
        window.sessionStorage.removeItem('mordisco_flash');
      }
    } catch {
      // Ignorar navegadores con almacenamiento bloqueado.
    }

    cargar();
  }, []);

  const pagosAprobados = useMemo(
    () => new Set(pagos.filter((pago) => pago.estado === 'aprobado').map((pago) => pago.anuncio_id)),
    [pagos]
  );

  const filtrados = useMemo(() => {
    const term = busqueda.trim().toLowerCase();
    if (!term) return anuncios;

    return anuncios.filter((ad) =>
      `${ad.titulo} ${ad.descripcion || ''} ${ad.plan?.nombre || ''} ${ad.distrito?.name || ''}`
        .toLowerCase()
        .includes(term)
    );
  }, [anuncios, busqueda]);

  const handleToggle = async (ad: any) => {
    setMessage('');
    setError('');

    const pendientePago = !ad.activo && precioPlan(ad.plan) > 0 && !pagosAprobados.has(ad.id);
    if (pendientePago) {
      setError('Este anuncio está pendiente de pago. Completa el pago para activarlo.');
      return;
    }

    if (!ad.activo && adEstaVencido(ad)) {
      setError('Este anuncio está vencido. Usa “Renovar” para activarlo con un nuevo periodo.');
      return;
    }

    setWorking(ad.id);
    const { error: updateError } = await supabase
      .from('anuncios')
      .update({ activo: !ad.activo, updated_at: new Date().toISOString() })
      .eq('id', ad.id);

    if (updateError) {
      setError(updateError.message);
    } else {
      setMessage(ad.activo ? 'Anuncio pausado.' : 'Anuncio reactivado.');
      await cargar();
    }

    setWorking(null);
  };

  const handleRepublish = async (ad: any) => {
    setMessage('');
    setError('');
    setWorking(ad.id);

    const { data, error: rpcError } = await supabase.rpc('republicar_anuncio', {
      p_anuncio_id: ad.id,
    });

    if (rpcError || !data?.ok) {
      const code = data?.error;
      if (code === 'en_espera') {
        setError(`Debes esperar ${data?.dias_restantes || 0} día(s) para republicar.`);
      } else if (code === 'sin_pago_aprobado') {
        setError('Este anuncio todavía no tiene un pago aprobado. Completa el pago para publicarlo.');
      } else if (code === 'vencido') {
        setError('Este anuncio está vencido. Usa “Renovar” para activarlo con un nuevo periodo.');
      } else {
        setError(data?.error || rpcError?.message || 'No se pudo republicar el anuncio.');
      }
    } else {
      setMessage('Anuncio republicado. Ahora aparece primero en el inicio.');
      await cargar();
    }

    setWorking(null);
  };

  const handleDelete = async (ad: any) => {
    if (!confirm(`¿Eliminar definitivamente "${ad.titulo}"? Esta acción no se puede deshacer.`)) {
      return;
    }

    setMessage('');
    setError('');
    setWorking(ad.id);

    const response = await fetch('/api/ofertante/anuncio/eliminar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ anuncioId: ad.id }),
    });
    const data = await response.json().catch(() => null);

    if (!response.ok || !data?.ok) {
      setError(data?.error || 'No se pudo eliminar el anuncio.');
    } else {
      setMessage('Anuncio eliminado.');
      await cargar();
    }

    setWorking(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-white">Mis anuncios</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Edita, pausa, renueva o elimina tus publicaciones.
          </p>
        </div>

        <Link
          href="/publicar"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold self-start"
        >
          <Plus className="w-4 h-4" />
          Nuevo anuncio
        </Link>
      </div>

      {message && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3" />
        <input
          type="text"
          value={busqueda}
          onChange={(event) => setBusqueda(event.target.value)}
          placeholder="Buscar en mis anuncios..."
          className="w-full bg-dark-900 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500"
        />
      </div>

      {loading ? (
        <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center text-zinc-400">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
          Cargando anuncios...
        </div>
      ) : filtrados.length === 0 ? (
        <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center">
          <p className="text-sm font-semibold text-white mb-1">
            {anuncios.length === 0 ? 'Aún no tienes anuncios' : 'No encontré coincidencias'}
          </p>
          <p className="text-xs text-zinc-400 mb-4">
            {anuncios.length === 0
              ? 'Publica tu primer servicio y empieza a recibir visitas.'
              : 'Prueba con otra palabra de búsqueda.'}
          </p>
          {anuncios.length === 0 && (
            <Link
              href="/publicar"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" />
              Publicar anuncio
            </Link>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtrados.map((ad) => {
            const vencido = adEstaVencido(ad);
            const pendientePago = !ad.activo && precioPlan(ad.plan) > 0 && !pagosAprobados.has(ad.id);
            const dias = daysUntil(ad.vigente_hasta);
            const porVencer = !vencido && dias !== null && dias >= 0 && dias <= 3;
            const ocupado = working === ad.id;
            const puedeRepublicar = pagosAprobados.has(ad.id) || precioPlan(ad.plan) <= 0;
            const diasRepublicar = diasParaRepublicar(ad, diasEsperaRepublicar);
            const republicarDisponible = diasRepublicar <= 0;
            const fechaRepublicar = fechaHabilitadaRepublicar(ad, diasEsperaRepublicar);

            return (
              <div
                key={ad.id}
                className={`glass-panel rounded-2xl border p-4 md:p-5 ${
                  pendientePago
                    ? 'border-amber-500/30 bg-amber-500/5'
                    : vencido
                      ? 'border-rose-500/20'
                      : 'border-white/10'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="flex gap-3 min-w-0">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-dark-900 border border-white/10 flex-shrink-0">
                      {ad.fotos?.[0] ? (
                        <img src={ad.fotos[0]} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-600">
                          Sin foto
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <h2 className="text-sm font-bold text-white truncate">{ad.titulo}</h2>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            pendientePago
                              ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                              : vencido
                                ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                                : ad.activo
                                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                                  : 'bg-white/5 text-zinc-400 border-white/10'
                          }`}
                        >
                          {pendientePago ? 'Pendiente de pago' : vencido ? 'Vencido' : ad.activo ? 'Activo' : 'Pausado'}
                        </span>
                        {porVencer && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300 border border-sky-500/30">
                            Por vencer
                          </span>
                        )}
                        {ad.es_vip && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            VIP
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-zinc-400">
                        {ad.plan?.nombre || 'Sin plan'} · {ad.distrito?.name || 'Virtual'}
                        {ad.distrito?.provincia?.name ? ` · ${ad.distrito.provincia.name}` : ''} ·{' '}
                        {vigenciaLabel(ad.vigente_hasta)}
                        {ad.publico_objetivo ? ` · Para ${ad.publico_objetivo}` : ''}
                      </p>
                      <p className="text-[10px] text-zinc-500 mt-1">
                        Creado: {formatDate(ad.created_at)} · {ad.total_vistas || 0} vistas ·{' '}
                        {ad.total_likes || 0} likes · {ad.total_clics_whatsapp || 0} clics WhatsApp
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <Link
                      href={`/ofertante/anuncios/${ad.id}/editar`}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-semibold transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar
                    </Link>

                    <Link
                      href={`/anuncio/${ad.id}`}
                      target="_blank"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-semibold transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Ver
                    </Link>

                    {ad.modalidad === 'presencial' && (
                      <button
                        type="button"
                        onClick={() => setMudarAd(ad)}
                        disabled={ocupado}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/20 text-sky-300 text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Mudarse
                      </button>
                    )}

                    {pendientePago && (
                      <Link
                        href={`/pago/${ad.id}?plan=${ad.plan_id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        Pagar ahora
                      </Link>
                    )}

                    {vencido && (
                      <Link
                        href={`/pago/${ad.id}?plan=${ad.plan_id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Renovar
                      </Link>
                    )}

                    {!pendientePago && !vencido && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggle(ad)}
                          disabled={ocupado}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-semibold transition-colors disabled:opacity-50"
                        >
                          {ad.activo ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          {ad.activo ? 'Pausar' : 'Activar'}
                        </button>

                        {puedeRepublicar && (
                          <button
                            type="button"
                            onClick={() => handleRepublish(ad)}
                            disabled={ocupado || !republicarDisponible}
                            title={
                              republicarDisponible
                                ? 'Volver a subir el anuncio al inicio'
                                : fechaRepublicar
                                  ? `Disponible desde ${fechaRepublicar.toLocaleDateString('es-PE')}`
                                  : 'Aún no disponible'
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-600/20 hover:bg-brand-600/30 border border-brand-500/30 text-brand-300 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${ocupado ? 'animate-spin' : ''}`} />
                            {republicarDisponible
                              ? 'Republicar'
                              : `Republicar en ${diasRepublicar} día${diasRepublicar === 1 ? '' : 's'}`}
                          </button>
                        )}
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDelete(ad)}
                      disabled={ocupado}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar
                    </button>
                  </div>
                </div>

                {pendientePago && (
                  <div className="mt-3 flex items-center gap-2 text-[11px] text-amber-300/90">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Este anuncio se creó con un plan de pago y todavía no está visible.
                  </div>
                )}

                <div className="mt-3 pt-3 border-t border-white/5 grid grid-cols-3 gap-2 text-[11px] text-zinc-400">
                  <span className="flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-sky-400" /> {ad.total_vistas || 0} vistas
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-rose-400" /> {ad.total_likes || 0} likes
                  </span>
                  <span className="flex items-center gap-1.5">
                    <MousePointerClick className="w-3.5 h-3.5 text-amber-400" />{' '}
                    {Number(ad.total_clics_whatsapp || 0) + Number(ad.total_clics_telegram || 0)} clics
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {mudarAd && userId && (
        <MudarUbicacionModal
          anuncio={mudarAd}
          userId={userId}
          onClose={() => setMudarAd(null)}
          onSaved={async () => {
            setMessage('Ubicación actualizada correctamente.');
            await cargar();
          }}
        />
      )}
    </div>
  );
}
