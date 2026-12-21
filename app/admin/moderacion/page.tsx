'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BadgeCheck,
  Crown,
  Eye,
  EyeOff,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  Power,
  RefreshCw,
  ShieldCheck,
  Store,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { formatDate } from '@/lib/utils';

type Tab = 'comentarios' | 'anuncios' | 'usuarios';

export default function ModeracionAdminPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [tab, setTab] = useState<Tab>('comentarios');
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [comentarios, setComentarios] = useState<any[]>([]);
  const [anuncios, setAnuncios] = useState<any[]>([]);
  const [usuarios, setUsuarios] = useState<any[]>([]);

  const cargarTodo = async () => {
    setLoading(true);
    setError('');

    const [comentariosRes, anunciosRes, usuariosRes] = await Promise.all([
      supabase
        .from('comentarios')
        .select('*, anuncio:anuncios(titulo)')
        .order('created_at', { ascending: false })
        .limit(500),
      supabase
        .from('anuncios')
        .select(
          'id, titulo, activo, es_vip, modalidad, publico_objetivo, referencia_ubicacion, talla, created_at, vigente_hasta, usuario_id, usuario:perfiles(nombre_comercial, telefono), plan:planes(nombre), distrito:distritos(name), anuncio_etiquetas(etiquetas(nombre))'
        )
        .order('created_at', { ascending: false })
        .limit(500),
      supabase
        .from('perfiles')
        .select('id, nombre_comercial, telefono, telefono_verificado, rol, created_at')
        .order('created_at', { ascending: false })
        .limit(500),
    ]);

    if (comentariosRes.error || anunciosRes.error || usuariosRes.error) {
      setError(
        comentariosRes.error?.message ||
          anunciosRes.error?.message ||
          usuariosRes.error?.message ||
          'No se pudieron cargar los datos.'
      );
    }

    setComentarios(comentariosRes.data || []);
    setAnuncios(anunciosRes.data || []);
    setUsuarios(usuariosRes.data || []);
    setLoading(false);
  };

  useEffect(() => {
    cargarTodo();
  }, []);

  const anunciosPorUsuario = useMemo(() => {
    const map = new Map<string, number>();
    for (const anuncio of anuncios) {
      map.set(anuncio.usuario_id, (map.get(anuncio.usuario_id) || 0) + 1);
    }
    return map;
  }, [anuncios]);

  const toggleActivoComentario = async (comentario: any) => {
    setWorking(comentario.id);
    setMessage('');
    setError('');

    const { error: updateError } = await supabase
      .from('comentarios')
      .update({ activo: !comentario.activo })
      .eq('id', comentario.id);

    if (updateError) setError(updateError.message);
    else {
      setMessage(comentario.activo ? 'Comentario oculto.' : 'Comentario visible.');
      setComentarios((prev) =>
        prev.map((item) =>
          item.id === comentario.id ? { ...item, activo: !comentario.activo } : item
        )
      );
    }

    setWorking(null);
  };

  const eliminarComentario = async (id: string) => {
    if (!confirm('¿Eliminar definitivamente este comentario?')) return;

    setWorking(id);
    setMessage('');
    setError('');

    const { error: deleteError } = await supabase.from('comentarios').delete().eq('id', id);

    if (deleteError) setError(deleteError.message);
    else {
      setMessage('Comentario eliminado.');
      setComentarios((prev) => prev.filter((item) => item.id !== id));
    }

    setWorking(null);
  };

  const toggleActivoAnuncio = async (anuncio: any) => {
    setWorking(anuncio.id);
    setMessage('');
    setError('');

    const { error: updateError } = await supabase
      .from('anuncios')
      .update({ activo: !anuncio.activo, updated_at: new Date().toISOString() })
      .eq('id', anuncio.id);

    if (updateError) setError(updateError.message);
    else {
      setMessage(anuncio.activo ? 'Anuncio pausado.' : 'Anuncio activado.');
      setAnuncios((prev) =>
        prev.map((item) =>
          item.id === anuncio.id ? { ...item, activo: !anuncio.activo } : item
        )
      );
    }

    setWorking(null);
  };

  const toggleVipAnuncio = async (anuncio: any) => {
    setWorking(anuncio.id);
    setMessage('');
    setError('');

    const { error: updateError } = await supabase
      .from('anuncios')
      .update({ es_vip: !anuncio.es_vip, updated_at: new Date().toISOString() })
      .eq('id', anuncio.id);

    if (updateError) setError(updateError.message);
    else {
      setMessage(anuncio.es_vip ? 'Anuncio ya no es VIP.' : 'Anuncio marcado como VIP.');
      setAnuncios((prev) =>
        prev.map((item) =>
          item.id === anuncio.id ? { ...item, es_vip: !anuncio.es_vip } : item
        )
      );
    }

    setWorking(null);
  };

  const eliminarAnuncio = async (anuncio: any) => {
    if (!confirm(`¿Eliminar definitivamente "${anuncio.titulo}" y sus pagos/comentarios?`)) return;

    setWorking(anuncio.id);
    setMessage('');
    setError('');

    try {
      const response = await fetch('/api/admin/anuncio/eliminar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ anuncioId: anuncio.id }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.ok) {
        setError(data?.error || 'No se pudo eliminar el anuncio.');
      } else {
        setMessage('Anuncio eliminado.');
        setAnuncios((prev) => prev.filter((item) => item.id !== anuncio.id));
      }
    } catch {
      setError('No se pudo eliminar el anuncio.');
    } finally {
      setWorking(null);
    }
  };

  const accionUsuario = async (
    usuario: any,
    accion:
      | 'verificar'
      | 'quitar_verificacion'
      | 'hacer_admin'
      | 'quitar_admin'
      | 'desactivar'
      | 'activar'
      | 'eliminar'
  ) => {
    const etiquetas: Record<typeof accion, string> = {
      verificar: 'marcar el WhatsApp como verificado',
      quitar_verificacion: 'quitar la verificación de WhatsApp',
      hacer_admin: 'dar permisos de administrador',
      quitar_admin: 'quitar los permisos de administrador',
      desactivar: 'desactivar esta cuenta (se ocultarán sus anuncios y no podrá entrar al panel)',
      activar: 'reactivar esta cuenta',
      eliminar: 'ELIMINAR definitivamente esta cuenta, sus anuncios, pagos y comentarios',
    };

    if (!confirm(`¿Confirmas ${etiquetas[accion]} a ${usuario.nombre_comercial}?`)) return;
    if (
      accion === 'eliminar' &&
      !confirm(
        `Esta acción es irreversible. Escribe mentalmente OK: ¿seguro que quieres borrar a ${usuario.nombre_comercial}?`
      )
    )
      return;

    setWorking(usuario.id);
    setMessage('');
    setError('');

    try {
      const response = await fetch('/api/admin/usuario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuarioId: usuario.id, accion }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.ok) {
        setError(data?.error || 'No se pudo actualizar el usuario.');
        return;
      }

      setMessage(accion === 'eliminar' ? 'Usuario eliminado.' : 'Usuario actualizado.');
      if (accion === 'eliminar') {
        setUsuarios((prev) => prev.filter((item) => item.id !== usuario.id));
        setAnuncios((prev) => prev.filter((item) => item.usuario_id !== usuario.id));
        return;
      }
      setUsuarios((prev) =>
        prev.map((item) => {
          if (item.id !== usuario.id) return item;
          if (accion === 'verificar') return { ...item, telefono_verificado: true };
          if (accion === 'quitar_verificacion') return { ...item, telefono_verificado: false };
          if (accion === 'hacer_admin') return { ...item, rol: 'admin' };
          if (accion === 'desactivar') return { ...item, rol: 'inactivo' };
          return { ...item, rol: 'ofertante' };
        })
      );
      if (accion === 'desactivar') {
        setAnuncios((prev) =>
          prev.map((item) => (item.usuario_id === usuario.id ? { ...item, activo: false } : item))
        );
      }
    } catch {
      setError('No se pudo actualizar el usuario.');
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between pb-6 border-b border-white/10 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-amber-400" />
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              Moderación y control
            </h1>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Comentarios, anuncios y cuentas de la plataforma.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin?tab=pagos"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-zinc-300 border border-white/10 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Panel admin</span>
          </Link>

          <button
            onClick={cargarTodo}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-zinc-300 border border-white/10 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refrescar</span>
          </button>
        </div>
      </div>

      <div className="flex gap-2 my-6 overflow-x-auto pb-1 text-xs font-bold border-b border-white/5">
        {(
          [
            ['comentarios', 'Comentarios', MessageCircle],
            ['anuncios', 'Anuncios', Store],
            ['usuarios', 'Usuarios', Users],
          ] as Array<[Tab, string, React.ComponentType<{ className?: string }>]>
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={`px-4 py-2.5 rounded-xl flex items-center gap-2 whitespace-nowrap transition-all ${
              tab === value
                ? 'bg-brand-600 text-white shadow-md'
                : 'text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/20">
              {value === 'comentarios'
                ? comentarios.length
                : value === 'anuncios'
                  ? anuncios.length
                  : usuarios.length}
            </span>
          </button>
        ))}
      </div>

      {message && (
        <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center text-zinc-400">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
          Cargando datos...
        </div>
      ) : tab === 'comentarios' ? (
        comentarios.length === 0 ? (
          <p className="text-xs text-zinc-400">No hay comentarios registrados.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {comentarios.map((comentario) => (
              <div
                key={comentario.id}
                className="glass-panel p-4 rounded-xl border border-white/10 flex flex-col md:flex-row md:items-start justify-between gap-3"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-zinc-500 mb-1">
                    {comentario.nombre_autor || 'Anónimo'} ·{' '}
                    {comentario.anuncio?.titulo || 'Anuncio'} ·{' '}
                    {formatDate(comentario.created_at)}
                  </p>
                  <p className="text-sm text-zinc-200 whitespace-pre-line">{comentario.contenido}</p>
                  <p className="text-[10px] mt-2 text-zinc-500 font-mono break-all">
                    ID autor: {comentario.usuario_id}
                  </p>
                  <p className="text-[10px] mt-1 text-zinc-500">
                    {comentario.activo ? 'Visible' : 'Oculto'}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => toggleActivoComentario(comentario)}
                    disabled={working === comentario.id}
                    className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold text-zinc-300 disabled:opacity-50"
                    title={comentario.activo ? 'Ocultar' : 'Mostrar'}
                  >
                    {comentario.activo ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    onClick={() => eliminarComentario(comentario.id)}
                    disabled={working === comentario.id}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-xs font-semibold text-rose-400 disabled:opacity-50"
                    title="Eliminar"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'anuncios' ? (
        anuncios.length === 0 ? (
          <p className="text-xs text-zinc-400">No hay anuncios registrados.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {anuncios.map((anuncio) => (
              <div
                key={anuncio.id}
                className={`glass-panel p-4 rounded-xl border flex flex-col md:flex-row md:items-start justify-between gap-3 ${
                  anuncio.activo ? 'border-white/10' : 'border-amber-500/20 bg-amber-500/5'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <Link
                      href={`/anuncio/${anuncio.id}`}
                      target="_blank"
                      className="text-sm font-bold text-white hover:text-brand-300 truncate"
                    >
                      {anuncio.titulo}
                    </Link>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                        anuncio.activo
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {anuncio.activo ? 'Activo' : 'Pausado'}
                    </span>
                    {anuncio.es_vip && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 inline-flex items-center gap-1">
                        <Crown className="w-3 h-3" /> VIP
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    {anuncio.usuario?.nombre_comercial || 'Ofertante'} ·{' '}
                    {anuncio.usuario?.telefono || 'Sin celular'} ·{' '}
                    {anuncio.plan?.nombre || 'Sin plan'} ·{' '}
                    {anuncio.modalidad === 'virtual' ? 'Virtual' : anuncio.distrito?.name || 'Presencial'}
                  </p>
                  <p className="text-[10px] text-zinc-500 mt-1">
                    Creado {formatDate(anuncio.created_at)}
                    {anuncio.vigente_hasta ? ` · Vence ${formatDate(anuncio.vigente_hasta)}` : ''}
                  </p>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg bg-white/5 border border-white/5 p-2">
                      <p className="text-zinc-500 font-semibold mb-0.5">Lugar de encuentro / referencia</p>
                      <p className="text-zinc-200">
                        {anuncio.modalidad === 'virtual'
                          ? 'Virtual'
                          : anuncio.referencia_ubicacion?.trim() || 'Sin referencia'}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/5 border border-white/5 p-2">
                      <p className="text-zinc-500 font-semibold mb-0.5">Talla / estatura</p>
                      <p className="text-zinc-200">{anuncio.talla?.trim() || 'No indicada'}</p>
                    </div>
                    <div className="rounded-lg bg-white/5 border border-white/5 p-2 sm:col-span-2">
                      <p className="text-zinc-500 font-semibold mb-0.5">Características / servicios (etiquetas)</p>
                      <p className="text-zinc-200">
                        {(anuncio.anuncio_etiquetas || [])
                          .map((rel: any) => rel?.etiquetas?.nombre)
                          .filter(Boolean)
                          .join(', ') || 'Sin etiquetas'}
                      </p>
                      <p className="mt-1 text-[10px] text-zinc-500">
                        Nota: “lugar de encuentro” y “tipo de servicio” se separarán cuando las etiquetas se agrupen desde Admin.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => toggleActivoAnuncio(anuncio)}
                    disabled={working === anuncio.id}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-semibold disabled:opacity-50"
                  >
                    {anuncio.activo ? (
                      <>
                        <Pause className="w-3.5 h-3.5" /> Pausar
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" /> Activar
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => toggleVipAnuncio(anuncio)}
                    disabled={working === anuncio.id}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 text-amber-300 text-xs font-semibold disabled:opacity-50"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    {anuncio.es_vip ? 'Quitar VIP' : 'Hacer VIP'}
                  </button>

                  <button
                    onClick={() => eliminarAnuncio(anuncio)}
                    disabled={working === anuncio.id}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 text-xs font-semibold disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Eliminar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : usuarios.length === 0 ? (
        <p className="text-xs text-zinc-400">No hay usuarios registrados.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {usuarios.map((usuario) => (
            <div
              key={usuario.id}
              className="glass-panel p-4 rounded-xl border border-white/10 flex flex-col md:flex-row md:items-start justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-brand-600 to-rose-500 flex items-center justify-center text-white font-extrabold flex-shrink-0">
                  {(usuario.nombre_comercial || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-bold text-white truncate">
                      {usuario.nombre_comercial}
                    </p>
                    {usuario.rol === 'admin' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-300 border border-brand-500/30">
                        Admin
                      </span>
                    )}
                    {usuario.rol === 'inactivo' && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-500/15 text-zinc-300 border border-zinc-500/30">
                        Inactivo
                      </span>
                    )}
                    {usuario.telefono_verificado ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1">
                        <BadgeCheck className="w-3 h-3" /> Verificado
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
                        Sin verificar
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    {usuario.telefono || 'Sin celular'} ·{' '}
                    {anunciosPorUsuario.get(usuario.id) || 0} anuncio(s) · Registrado{' '}
                    {formatDate(usuario.created_at)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                <button
                  onClick={() =>
                    accionUsuario(
                      usuario,
                      usuario.telefono_verificado ? 'quitar_verificacion' : 'verificar'
                    )
                  }
                  disabled={working === usuario.id}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-semibold disabled:opacity-50"
                >
                  <UserRound className="w-3.5 h-3.5" />
                  {usuario.telefono_verificado ? 'Quitar verificación' : 'Verificar WhatsApp'}
                </button>

                <button
                  onClick={() =>
                    accionUsuario(usuario, usuario.rol === 'admin' ? 'quitar_admin' : 'hacer_admin')
                  }
                  disabled={working === usuario.id}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold disabled:opacity-50 ${
                    usuario.rol === 'admin'
                      ? 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/20 text-rose-300'
                      : 'bg-brand-500/10 hover:bg-brand-500/20 border-brand-500/20 text-brand-300'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {usuario.rol === 'admin' ? 'Quitar admin' : 'Hacer admin'}
                </button>

                <button
                  onClick={() =>
                    accionUsuario(usuario, usuario.rol === 'inactivo' ? 'activar' : 'desactivar')
                  }
                  disabled={working === usuario.id}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 text-amber-300 text-xs font-semibold disabled:opacity-50"
                >
                  <Power className="w-3.5 h-3.5" />
                  {usuario.rol === 'inactivo' ? 'Activar cuenta' : 'Desactivar'}
                </button>

                <button
                  onClick={() => accionUsuario(usuario, 'eliminar')}
                  disabled={working === usuario.id}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 text-xs font-semibold disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Eliminar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
