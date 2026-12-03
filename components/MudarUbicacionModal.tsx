'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, MapPin, X } from 'lucide-react';
import LocationCombobox from '@/components/LocationCombobox';
import { createClient } from '@/lib/supabase/client';
import { formatDistritoProvincia } from '@/lib/utils';
import { useUbigeo, type UbigeoOption } from '@/lib/ubigeo';

type AnuncioMudar = {
  id: string;
  titulo: string;
  modalidad?: string | null;
  distrito_id?: string | null;
  distrito?: {
    name?: string | null;
    provincia?: { name?: string | null } | null;
  } | null;
};

export default function MudarUbicacionModal({
  anuncio,
  userId,
  onClose,
  onSaved,
}: {
  anuncio: AnuncioMudar;
  userId: string;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const supabase = useMemo(() => createClient(), []);
  const { options, loading, error: ubigeoError } = useUbigeo();
  const [selected, setSelected] = useState<UbigeoOption | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const ubicacionActual = formatDistritoProvincia(
    anuncio.distrito?.name,
    anuncio.distrito?.provincia?.name
  );

  useEffect(() => {
    if (!anuncio.distrito_id || options.length === 0) return;

    const actual = options.find(
      (option) => option.level === 'distrito' && option.id === String(anuncio.distrito_id)
    );

    if (actual) setSelected(actual);
  }, [anuncio.distrito_id, options]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) onClose();
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, saving]);

  const handleSave = async () => {
    if (!selected || selected.level !== 'distrito') {
      setError('Selecciona un distrito para guardar la nueva ubicación.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const { data, error: updateError } = await supabase
        .from('anuncios')
        .update({
          distrito_id: selected.id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', anuncio.id)
        .eq('usuario_id', userId)
        .select('id')
        .maybeSingle();

      if (updateError) throw updateError;
      if (!data) {
        throw new Error('No se pudo actualizar el anuncio. Verifica que siga siendo tuyo.');
      }

      await onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'No se pudo actualizar la ubicación.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Mudar ubicación del anuncio"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-dark-950 p-5 shadow-2xl shadow-black/60">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-white">
              <MapPin className="h-5 w-5 text-brand-400" />
              Mudarse
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Actualiza solo la ubicación de <span className="text-zinc-200">{anuncio.titulo}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-dark-900/60 p-3">
          <p className="text-[11px] text-zinc-400">
            Ubicación actual:{' '}
            <span className="font-semibold text-zinc-200">
              {ubicacionActual || 'Sin ubicación registrada'}
            </span>
          </p>
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs font-semibold text-zinc-300">
            Nuevo distrito
          </label>
          <LocationCombobox
            options={options}
            value={selected}
            onChange={setSelected}
            loading={loading}
            error={ubigeoError}
            onlyLevel="distrito"
            placeholder="Escribe el nuevo distrito..."
          />
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <p className="mt-3 text-[10px] text-zinc-500">
          No se modificarán el título, la descripción, las fotos ni las etiquetas del anuncio.
        </p>

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-zinc-300 transition-colors hover:bg-white/10 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!selected || saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
            {saving ? 'Guardando...' : 'Guardar nueva ubicación'}
          </button>
        </div>
      </div>
    </div>
  );
}
