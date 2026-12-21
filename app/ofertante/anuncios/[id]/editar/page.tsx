'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Globe,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Ruler,
  Save,
  Upload,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { convertImageToWebP } from '@/lib/utils';

export default function EditarAnuncioPage() {
  const params = useParams();
  const router = useRouter();
  const anuncioId = params?.id as string;
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [plan, setPlan] = useState<any>(null);
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [edad, setEdad] = useState<number | ''>('');
  const [modalidad, setModalidad] = useState<'presencial' | 'virtual'>('presencial');
  const [publicoObjetivo, setPublicoObjetivo] = useState<'hombres' | 'mujeres'>('hombres');
  const [referenciaUbicacion, setReferenciaUbicacion] = useState('');
  const [talla, setTalla] = useState('');
  const [permitirComentarios, setPermitirComentarios] = useState(true);

  const [departamentos, setDepartamentos] = useState<any[]>([]);
  const [provincias, setProvincias] = useState<any[]>([]);
  const [distritos, setDistritos] = useState<any[]>([]);
  const [selectedDep, setSelectedDep] = useState('');
  const [selectedProv, setSelectedProv] = useState('');
  const [selectedDist, setSelectedDist] = useState('');

  const [allTags, setAllTags] = useState<any[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  const [existingPhotos, setExistingPhotos] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<File[]>([]);
  const [newPreviews, setNewPreviews] = useState<string[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [pesoMaxFotoMb, setPesoMaxFotoMb] = useState(5);

  const photoLimit = Number(plan?.limite_fotos || 5);
  const totalPhotos = existingPhotos.length + newPhotos.length;

  useEffect(() => {
    let activo = true;

    async function cargar() {
      setLoading(true);
      setError('');

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || user.is_anonymous) {
        router.replace('/login?next=/ofertante/anuncios');
        return;
      }

      const { data: ad, error: adError } = await supabase
        .from('anuncios')
        .select(
          `*,
          plan:planes(nombre, precio, limite_fotos, dias_duracion, es_destacado),
          distrito:distritos(id, name, province_id, department_id),
          anuncio_etiquetas(etiqueta_id)`
        )
        .eq('id', anuncioId)
        .maybeSingle();

      if (adError || !ad || ad.usuario_id !== user.id) {
        if (activo) {
          setNotFound(true);
          setLoading(false);
        }
        return;
      }

      const [depsRes, tagsRes, configRes] = await Promise.all([
        supabase.from('departamentos').select('id, name').order('name'),
        supabase.from('etiquetas').select('id, nombre').eq('activo', true).order('orden'),
        supabase
          .from('configuracion_admin')
          .select('peso_max_foto_mb')
          .eq('id', 1)
          .maybeSingle(),
      ]);

      let provinciasCargadas: any[] = [];
      let distritosCargados: any[] = [];

      if (ad.distrito?.department_id) {
        const { data: provs } = await supabase
          .from('provincias')
          .select('id, name')
          .eq('department_id', ad.distrito.department_id)
          .order('name');

        provinciasCargadas = provs || [];
      }

      if (ad.distrito?.province_id) {
        const { data: dists } = await supabase
          .from('distritos')
          .select('id, name')
          .eq('province_id', ad.distrito.province_id)
          .order('name');

        distritosCargados = dists || [];
      }

      if (!activo) return;

      setPlan(ad.plan || null);
      setTitulo(ad.titulo || '');
      setDescripcion(ad.descripcion || '');
      setEdad(ad.edad ?? '');
      setModalidad(ad.modalidad === 'virtual' ? 'virtual' : 'presencial');
      setPublicoObjetivo(ad.publico_objetivo === 'mujeres' ? 'mujeres' : 'hombres');
      setReferenciaUbicacion((ad as any).referencia_ubicacion || '');
      setTalla((ad as any).talla || '');
      setPermitirComentarios(ad.permitir_comentarios !== false);
      setDepartamentos(depsRes.data || []);
      setAllTags(tagsRes.data || []);
      if (configRes.data?.peso_max_foto_mb) {
        setPesoMaxFotoMb(Number(configRes.data.peso_max_foto_mb) || 5);
      }
      setSelectedTags((ad.anuncio_etiquetas || []).map((rel: any) => rel.etiqueta_id));
      setExistingPhotos(Array.isArray(ad.fotos) ? ad.fotos.filter(Boolean) : []);
      setSelectedDep(ad.distrito?.department_id || '');
      setSelectedProv(ad.distrito?.province_id || '');
      setSelectedDist(ad.distrito?.id || '');
      setProvincias(provinciasCargadas);
      setDistritos(distritosCargados);
      setLoading(false);
    }

    if (anuncioId) cargar();

    return () => {
      activo = false;
    };
  }, [anuncioId, router, supabase]);

  const handleDepartamentoChange = async (value: string) => {
    setSelectedDep(value);
    setSelectedProv('');
    setSelectedDist('');
    setDistritos([]);
    setProvincias([]);

    if (!value) return;

    const { data } = await supabase
      .from('provincias')
      .select('id, name')
      .eq('department_id', value)
      .order('name');

    setProvincias(data || []);
  };

  const handleProvinciaChange = async (value: string) => {
    setSelectedProv(value);
    setSelectedDist('');
    setDistritos([]);

    if (!value) return;

    const { data } = await supabase
      .from('distritos')
      .select('id, name')
      .eq('province_id', value)
      .order('name');

    setDistritos(data || []);
  };

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files) return;

    const files = Array.from(event.target.files);
    if (totalPhotos + files.length > photoLimit) {
      setError(`Tu plan permite un máximo de ${photoLimit} fotos.`);
      return;
    }

    setCompressing(true);
    setError('');

    try {
      const compressed: File[] = [];
      const previews: string[] = [];
      const maxBytes = pesoMaxFotoMb * 1024 * 1024;
      const rechazadas: string[] = [];

      for (const file of files) {
        const webp = await convertImageToWebP(file);

        if (webp.size > maxBytes) {
          rechazadas.push(file.name);
          continue;
        }

        compressed.push(webp);
        previews.push(URL.createObjectURL(webp));
      }

      setNewPhotos((prev) => [...prev, ...compressed]);
      setNewPreviews((prev) => [...prev, ...previews]);

      if (rechazadas.length > 0) {
        setError(
          `Estas fotos superan el máximo de ${pesoMaxFotoMb} MB por imagen: ${rechazadas.join(', ')}`
        );
      }
    } catch (err: any) {
      setError(err?.message || 'No se pudieron procesar las imágenes.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!titulo.trim() || !descripcion.trim()) {
      setError('El título y la descripción son obligatorios.');
      return;
    }

    if (modalidad === 'presencial' && !selectedDist) {
      setError('Selecciona el distrito para la modalidad presencial.');
      return;
    }

    if (modalidad === 'presencial' && referenciaUbicacion.trim().length > 60) {
      setError('La referencia de ubicación debe tener máximo 60 caracteres.');
      return;
    }

    if (talla.trim().length > 20) {
      setError('La talla/estatura es muy larga.');
      return;
    }

    setSaving(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || user.is_anonymous) {
        throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.');
      }

      const uploaded: string[] = [];

      for (const file of newPhotos) {
        const fileName = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
        const { error: uploadError } = await supabase.storage.from('anuncios').upload(fileName, file, {
          contentType: 'image/webp',
          upsert: true,
        });

        if (uploadError) throw uploadError;

        const { data: publicUrl } = supabase.storage.from('anuncios').getPublicUrl(fileName);
        uploaded.push(publicUrl.publicUrl);
      }

      const fotos = [...existingPhotos, ...uploaded];

      const { error: updateError } = await supabase
        .from('anuncios')
        .update({
          titulo: titulo.trim(),
          descripcion: descripcion.trim(),
          edad: Number(edad) || null,
          modalidad,
          publico_objetivo: publicoObjetivo,
          distrito_id: modalidad === 'presencial' ? selectedDist : null,
          referencia_ubicacion:
            modalidad === 'presencial' ? referenciaUbicacion.trim() || null : null,
          talla: talla.trim() || null,
          permitir_comentarios: permitirComentarios,
          fotos: fotos.length > 0 ? fotos : ['/placeholder.jpg'],
          updated_at: new Date().toISOString(),
        })
        .eq('id', anuncioId)
        .eq('usuario_id', user.id);

      if (updateError) throw updateError;

      const { error: deleteTagsError } = await supabase
        .from('anuncio_etiquetas')
        .delete()
        .eq('anuncio_id', anuncioId);

      if (deleteTagsError) throw deleteTagsError;

      if (selectedTags.length > 0) {
        const { error: tagsError } = await supabase.from('anuncio_etiquetas').insert(
          selectedTags.map((etiquetaId) => ({
            anuncio_id: anuncioId,
            etiqueta_id: etiquetaId,
          }))
        );

        if (tagsError) throw tagsError;
      }

      setExistingPhotos(fotos);
      setNewPhotos([]);
      setNewPreviews([]);

      // Aviso para la lista de anuncios y volver a la ruta principal.
      try {
        window.sessionStorage.setItem('mordisco_flash', 'Anuncio actualizado correctamente.');
      } catch {
        // Ignorar navegadores con almacenamiento bloqueado.
      }
      router.replace('/ofertante/anuncios');
    } catch (err: any) {
      setError(err?.message || 'No se pudo guardar el anuncio.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
        Cargando anuncio...
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center">
        <h1 className="text-lg font-bold text-white mb-2">Anuncio no encontrado</h1>
        <p className="text-xs text-zinc-400 mb-4">
          No existe o no pertenece a tu cuenta.
        </p>
        <Link
          href="/ofertante/anuncios"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a mis anuncios
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link
          href="/ofertante/anuncios"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors mb-3"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver a mis anuncios
        </Link>
        <h1 className="text-2xl md:text-3xl font-extrabold text-white">Editar anuncio</h1>
        <p className="text-xs text-zinc-400 mt-1">
          Plan actual: <span className="text-zinc-200 font-semibold">{plan?.nombre || 'Sin plan'}</span> ·{' '}
          {photoLimit} fotos permitidas
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="flex flex-col gap-5">
        <div className="glass-panel rounded-2xl border border-white/10 p-5 flex flex-col gap-4">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider">Contenido</h2>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">Título *</label>
            <input
              type="text"
              value={titulo}
              onChange={(event) => setTitulo(event.target.value)}
              required
              className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Edad</label>
              <input
                type="number"
                min={18}
                max={99}
                value={edad}
                onChange={(event) => setEdad(event.target.value ? Number(event.target.value) : '')}
                className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Modalidad</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModalidad('presencial')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                    modalidad === 'presencial'
                      ? 'bg-brand-600 border-brand-500 text-white'
                      : 'bg-dark-900 border-white/10 text-zinc-400'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Presencial
                </button>
                <button
                  type="button"
                  onClick={() => setModalidad('virtual')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-all ${
                    modalidad === 'virtual'
                      ? 'bg-brand-600 border-brand-500 text-white'
                      : 'bg-dark-900 border-white/10 text-zinc-400'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Virtual
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              ¿A quién van dirigidos tus servicios?
            </label>
            <div className="grid grid-cols-2 gap-2 max-w-sm rounded-xl bg-dark-900 p-1">
              <button
                type="button"
                onClick={() => setPublicoObjetivo('hombres')}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                  publicoObjetivo === 'hombres'
                    ? 'bg-sky-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Hombres
              </button>
              <button
                type="button"
                onClick={() => setPublicoObjetivo('mujeres')}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                  publicoObjetivo === 'mujeres'
                    ? 'bg-rose-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Mujeres
              </button>
            </div>
          </div>

          {modalidad === 'presencial' && (
            <div className="p-3 rounded-xl bg-dark-900 border border-white/5 flex flex-col gap-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Departamento</label>
                  <select
                    value={selectedDep}
                    onChange={(event) => handleDepartamentoChange(event.target.value)}
                    className="w-full bg-dark-950 border border-white/10 rounded-lg p-2 text-xs text-white"
                  >
                    <option value="">Selecciona Departamento</option>
                    {departamentos.map((dep) => (
                      <option key={dep.id} value={dep.id}>
                        {dep.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Provincia</label>
                  <select
                    value={selectedProv}
                    onChange={(event) => handleProvinciaChange(event.target.value)}
                    disabled={!selectedDep}
                    className="w-full bg-dark-950 border border-white/10 rounded-lg p-2 text-xs text-white disabled:opacity-40"
                  >
                    <option value="">Selecciona Provincia</option>
                    {provincias.map((prov) => (
                      <option key={prov.id} value={prov.id}>
                        {prov.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Distrito *</label>
                  <select
                    value={selectedDist}
                    onChange={(event) => setSelectedDist(event.target.value)}
                    disabled={!selectedProv}
                    className="w-full bg-dark-950 border border-white/10 rounded-lg p-2 text-xs text-white disabled:opacity-40"
                  >
                    <option value="">Selecciona Distrito</option>
                    {distritos.map((dist) => (
                      <option key={dist.id} value={dist.id}>
                        {dist.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Referencia de ubicación <span className="text-zinc-500">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={referenciaUbicacion}
                  onChange={(event) => setReferenciaUbicacion(event.target.value.slice(0, 60))}
                  maxLength={60}
                  placeholder="Ej. Cerca al parque principal, referencia para llegar"
                  className="w-full bg-dark-950 border border-white/10 rounded-lg p-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500"
                />
                <p className="mt-1 text-[10px] text-zinc-500">
                  Solo visible en modalidad presencial. Máx. 60 caracteres ({referenciaUbicacion.length}/60).
                </p>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">Descripción *</label>
            <textarea
              rows={5}
              value={descripcion}
              onChange={(event) => setDescripcion(event.target.value)}
              required
              className="w-full bg-dark-900 border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-brand-500"
            />
          </div>

          {allTags.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Características rápidas
              </label>
              <div className="flex flex-wrap gap-2">
                {allTags.map((tag) => {
                  const selected = selectedTags.includes(tag.id);
                  return (
                    <button
                      type="button"
                      key={tag.id}
                      onClick={() =>
                        setSelectedTags((prev) =>
                          selected ? prev.filter((id) => id !== tag.id) : [...prev, tag.id]
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                        selected
                          ? 'bg-brand-600 border-brand-500 text-white'
                          : 'bg-dark-900 border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {tag.nombre}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1 flex items-center gap-1.5">
              <Ruler className="w-3.5 h-3.5 text-brand-400" />
              Talla / estatura <span className="text-zinc-500 font-normal">(opcional)</span>
            </label>
            <input
              type="text"
              value={talla}
              onChange={(event) => setTalla(event.target.value.slice(0, 20))}
              maxLength={20}
              placeholder="Ej. 162cm"
              className="w-full max-w-xs bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-zinc-300 font-medium">Permitir comentarios</span>
            <button
              type="button"
              onClick={() => setPermitirComentarios((prev) => !prev)}
              className={`w-11 h-6 rounded-full transition-colors relative ${
                permitirComentarios ? 'bg-brand-600' : 'bg-dark-800'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                  permitirComentarios ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="glass-panel rounded-2xl border border-white/10 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-brand-400" />
              Fotos
            </h2>
            <span className="text-[11px] text-zinc-400">
              {totalPhotos} / {photoLimit}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {existingPhotos.map((src, index) => (
              <div key={`${src}-${index}`} className="relative aspect-square rounded-xl overflow-hidden border border-white/10">
                <img src={src} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setExistingPhotos((prev) => prev.filter((_, i) => i !== index))}
                  className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white text-[10px] hover:bg-rose-600"
                >
                  ✕
                </button>
              </div>
            ))}

            {newPreviews.map((src, index) => (
              <div key={`${src}-${index}`} className="relative aspect-square rounded-xl overflow-hidden border border-brand-500/40">
                <img src={src} alt="" className="w-full h-full object-cover" />
                <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-brand-600 text-white text-[9px] font-bold">
                  Nueva
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNewPhotos((prev) => prev.filter((_, i) => i !== index));
                    setNewPreviews((prev) => prev.filter((_, i) => i !== index));
                  }}
                  className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white text-[10px] hover:bg-rose-600"
                >
                  ✕
                </button>
              </div>
            ))}

            {totalPhotos < photoLimit && (
              <label className="aspect-square rounded-xl border-2 border-dashed border-white/20 hover:border-brand-500 flex flex-col items-center justify-center cursor-pointer transition-colors text-center p-2">
                <Upload className="w-6 h-6 text-zinc-400 mb-1" />
                <span className="text-[11px] text-zinc-300 font-medium">
                  {compressing ? 'Optimizando...' : 'Agregar foto'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileSelect}
                  disabled={compressing}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <p className="text-[10px] text-zinc-500">
            Las fotos nuevas se comprimen a WebP antes de subirse. Máximo {pesoMaxFotoMb} MB por
            imagen.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="submit"
            disabled={saving || compressing}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-brand-600 to-rose-600 hover:from-brand-500 hover:to-rose-500 text-white text-sm font-bold shadow-lg shadow-brand-600/20 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Guardando cambios...' : 'Guardar cambios'}
          </button>

          <Link
            href="/ofertante/anuncios"
            className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 text-sm font-semibold"
          >
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  );
}
