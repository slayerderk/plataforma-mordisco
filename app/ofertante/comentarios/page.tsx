'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Eye,
  EyeOff,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { formatDate } from '@/lib/utils';

type Comentario = {
  id: string;
  anuncio_id: string;
  usuario_id: string;
  contenido: string;
  activo: boolean | null;
  created_at: string | null;
  anuncio?: { titulo: string | null } | null;
  usuario?: { nombre_comercial: string | null } | null;
};

export default function OfertanteComentariosPage() {
  const [loading, setLoading] = useState(true);
  const [comentarios, setComentarios] = useState<Comentario[]>([]);
  const [anuncios, setAnuncios] = useState<any[]>([]);
  const [filtroAnuncio, setFiltroAnuncio] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'visibles' | 'ocultos'>('todos');
  const [working, setWorking] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const cargar = async () => {
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/ofertante/comentarios', { cache: 'no-store' });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.ok) {
        setError(data?.error || 'No se pudieron cargar los comentarios.');
        return;
      }

      setComentarios(data.comentarios || []);
      setAnuncios(data.anuncios || []);
    } catch {
      setError('No se pudieron cargar los comentarios.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargar();
  }, []);

  const filtrados = useMemo(() => {
    return comentarios.filter((comentario) => {
      if (filtroAnuncio && comentario.anuncio_id !== filtroAnuncio) return false;
      if (filtroEstado === 'visibles' && !comentario.activo) return false;
      if (filtroEstado === 'ocultos' && comentario.activo) return false;
      return true;
    });
  }, [comentarios, filtroAnuncio, filtroEstado]);

  const moderar = async (comentario: Comentario, accion: 'ocultar' | 'mostrar' | 'eliminar') => {
    if (accion === 'eliminar' && !confirm('¿Eliminar definitivamente este comentario?')) {
      return;
    }

    setWorking(comentario.id);
    setError('');
    setMessage('');

    try {
      const response = await fetch('/api/ofertante/comentarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ comentarioId: comentario.id, accion }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.ok) {
        setError(data?.error || 'No se pudo moderar el comentario.');
        return;
      }

      setMessage(
        accion === 'eliminar'
          ? 'Comentario eliminado.'
          : accion === 'ocultar'
            ? 'Comentario oculto del anuncio.'
            : 'Comentario visible nuevamente.'
      );

      if (accion === 'eliminar') {
        setComentarios((prev) => prev.filter((item) => item.id !== comentario.id));
      } else {
        setComentarios((prev) =>
          prev.map((item) =>
            item.id === comentario.id ? { ...item, activo: accion === 'mostrar' } : item
          )
        );
      }
    } catch {
      setError('No se pudo moderar el comentario.');
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-white">Comentarios</h1>
        <p className="text-xs text-zinc-400 mt-1">
          Revisa y modera los comentarios que reciben tus anuncios.
        </p>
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

      <div className="flex flex-col sm:flex-row gap-3">
        <select
          value={filtroAnuncio}
          onChange={(event) => setFiltroAnuncio(event.target.value)}
          className="flex-1 bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
        >
          <option value="">Todos mis anuncios</option>
          {anuncios.map((ad) => (
            <option key={ad.id} value={ad.id}>
              {ad.titulo}
            </option>
          ))}
        </select>

        <select
          value={filtroEstado}
          onChange={(event) =>
            setFiltroEstado(event.target.value as 'todos' | 'visibles' | 'ocultos')
          }
          className="bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
        >
          <option value="todos">Todos los estados</option>
          <option value="visibles">Visibles</option>
          <option value="ocultos">Ocultos</option>
        </select>
      </div>

      {loading ? (
        <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center text-zinc-400">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
          Cargando comentarios...
        </div>
      ) : filtrados.length === 0 ? (
        <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center">
          <MessageCircle className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
          <p className="text-sm font-semibold text-white mb-1">
            {comentarios.length === 0 ? 'Todavía no recibes comentarios' : 'No hay coincidencias'}
          </p>
          <p className="text-xs text-zinc-400">
            {comentarios.length === 0
              ? 'Cuando alguien comente en tus anuncios, aparecerá aquí.'
              : 'Prueba con otro filtro.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtrados.map((comentario) => {
            const ocupado = working === comentario.id;

            return (
              <div
                key={comentario.id}
                className={`glass-panel rounded-2xl border p-4 md:p-5 ${
                  comentario.activo ? 'border-white/10' : 'border-amber-500/20 bg-amber-500/5'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                        <UserRound className="w-3.5 h-3.5 text-zinc-400" />
                        {comentario.usuario?.nombre_comercial || 'Usuario'}
                      </span>
                      {!comentario.activo && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
                          Oculto
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap">
                      {comentario.contenido}
                    </p>

                    <p className="text-[10px] text-zinc-500 mt-2">
                      En{' '}
                      <Link
                        href={`/anuncio/${comentario.anuncio_id}`}
                        target="_blank"
                        className="text-brand-400 hover:text-brand-300"
                      >
                        {comentario.anuncio?.titulo || 'tu anuncio'}
                      </Link>{' '}
                      · {formatDate(comentario.created_at)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => moderar(comentario, comentario.activo ? 'ocultar' : 'mostrar')}
                      disabled={ocupado}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-semibold disabled:opacity-50"
                    >
                      {comentario.activo ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          Ocultar
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          Mostrar
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => moderar(comentario, 'eliminar')}
                      disabled={ocupado}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 text-xs font-semibold disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 flex items-start gap-2 text-[11px] text-zinc-400">
        <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
        <span>
          Ocultar un comentario no lo elimina: deja de mostrarse en tu anuncio, pero puedes
          volver a hacerlo visible cuando quieras.
        </span>
      </div>
    </div>
  );
}
