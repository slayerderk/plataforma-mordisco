'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  KeyRound,
  Loader2,
  MessageCircle,
  Save,
  ShieldCheck,
  Smartphone,
  UserRound,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatDate } from '@/lib/utils';

export default function OfertantePerfilPage() {
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [perfil, setPerfil] = useState<any>(null);
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState('');

  // Perfil
  const [nombre, setNombre] = useState('');
  const [publicoObjetivo, setPublicoObjetivo] = useState<'hombres' | 'mujeres'>('mujeres');
  const [guardandoPerfil, setGuardandoPerfil] = useState(false);
  const [perfilError, setPerfilError] = useState('');
  const [perfilOk, setPerfilOk] = useState('');

  // Celular
  const [nuevoTelefono, setNuevoTelefono] = useState('');
  const [otpPaso, setOtpPaso] = useState(false);
  const [otpCodigo, setOtpCodigo] = useState('');
  const [otpDebug, setOtpDebug] = useState('');
  const [enviandoOtp, setEnviandoOtp] = useState(false);
  const [verificandoOtp, setVerificandoOtp] = useState(false);
  const [telefonoError, setTelefonoError] = useState('');
  const [telefonoOk, setTelefonoOk] = useState('');

  // Contraseña
  const [claveActual, setClaveActual] = useState('');
  const [claveNueva, setClaveNueva] = useState('');
  const [claveConfirmar, setClaveConfirmar] = useState('');
  const [cambiandoClave, setCambiandoClave] = useState(false);
  const [claveError, setClaveError] = useState('');
  const [claveOk, setClaveOk] = useState('');

  const cargarPerfil = async () => {
    setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || user.is_anonymous) {
      setLoading(false);
      return;
    }

    setUserId(user.id);
    setEmail(user.email || '');

    const { data } = await supabase
      .from('perfiles')
      .select('nombre_comercial, telefono, telefono_verificado, publico_objetivo, created_at, rol')
      .eq('id', user.id)
      .maybeSingle();

    setPerfil(data);
    setNombre(data?.nombre_comercial || '');
    setPublicoObjetivo(data?.publico_objetivo === 'hombres' ? 'hombres' : 'mujeres');
    setLoading(false);
  };

  useEffect(() => {
    cargarPerfil();
  }, []);

  const guardarPerfil = async (event: React.FormEvent) => {
    event.preventDefault();
    setPerfilError('');
    setPerfilOk('');

    if (!nombre.trim()) {
      setPerfilError('Ingresa tu nombre comercial.');
      return;
    }

    setGuardandoPerfil(true);

    const { error } = await supabase
      .from('perfiles')
      .update({
        nombre_comercial: nombre.trim(),
        publico_objetivo: publicoObjetivo,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    if (error) {
      setPerfilError(error.message);
    } else {
      setPerfilOk('Datos comerciales actualizados.');
      setPerfil((prev: any) => ({
        ...prev,
        nombre_comercial: nombre.trim(),
        publico_objetivo: publicoObjetivo,
      }));
    }

    setGuardandoPerfil(false);
  };

  const solicitarOtp = async () => {
    setTelefonoError('');
    setTelefonoOk('');

    const digitos = nuevoTelefono.replace(/\D/g, '');
    if (digitos.length !== 9) {
      setTelefonoError('Ingresa un celular peruano de 9 dígitos.');
      return;
    }

    setEnviandoOtp(true);

    try {
      const response = await fetch('/api/otp/solicitar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telefono: digitos, nombre: nombre || perfil?.nombre_comercial || '' }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.ok) {
        setTelefonoError(data?.error || 'No se pudo enviar el código.');
        return;
      }

      setOtpPaso(true);
      setOtpCodigo('');
      setOtpDebug(data.debugCode || '');

      if (data.warning) setTelefonoError(data.warning);
      else setTelefonoOk('Te enviamos un código por WhatsApp.');
    } catch {
      setTelefonoError('No se pudo enviar el código.');
    } finally {
      setEnviandoOtp(false);
    }
  };

  const verificarOtp = async () => {
    setTelefonoError('');
    setTelefonoOk('');

    if (!/^\d{6}$/.test(otpCodigo)) {
      setTelefonoError('Ingresa el código de 6 dígitos.');
      return;
    }

    setVerificandoOtp(true);

    try {
      const response = await fetch('/api/otp/verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo: otpCodigo }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.ok) {
        setTelefonoError(data?.error || 'El código es incorrecto.');
        return;
      }

      setOtpPaso(false);
      setOtpCodigo('');
      setOtpDebug('');
      setNuevoTelefono('');
      setTelefonoOk('Celular verificado y actualizado correctamente.');
      await supabase.auth.refreshSession();
      await cargarPerfil();
    } catch {
      setTelefonoError('No se pudo verificar el código.');
    } finally {
      setVerificandoOtp(false);
    }
  };

  const cambiarClave = async (event: React.FormEvent) => {
    event.preventDefault();
    setClaveError('');
    setClaveOk('');

    if (claveNueva.length < 8) {
      setClaveError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (claveNueva !== claveConfirmar) {
      setClaveError('Las contraseñas nuevas no coinciden.');
      return;
    }

    setCambiandoClave(true);

    try {
      const response = await fetch('/api/ofertante/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actual: claveActual, nueva: claveNueva }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.ok) {
        setClaveError(data?.error || 'No se pudo cambiar la contraseña.');
        return;
      }

      setClaveActual('');
      setClaveNueva('');
      setClaveConfirmar('');
      setClaveOk('Contraseña actualizada correctamente.');
    } catch {
      setClaveError('No se pudo cambiar la contraseña.');
    } finally {
      setCambiandoClave(false);
    }
  };

  if (loading) {
    return (
      <div className="glass-panel rounded-2xl border border-white/10 p-10 text-center text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-3" />
        Cargando tu perfil...
      </div>
    );
  }

  const verificado = Boolean(perfil?.telefono_verificado);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl md:text-3xl font-extrabold text-white">Mi perfil</h1>
        <p className="text-xs text-zinc-400 mt-1">
          Actualiza tu nombre comercial, tu celular de contacto y tu contraseña.
        </p>
      </div>

      <div className="glass-panel rounded-2xl border border-white/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-brand-600 to-rose-500 flex items-center justify-center text-white font-extrabold text-xl">
            {(perfil?.nombre_comercial || 'M').charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="text-base font-bold text-white">{perfil?.nombre_comercial || 'Ofertante'}</p>
            <p className="text-xs text-zinc-400">{perfil?.telefono || 'Sin celular registrado'}</p>
            <span
              className={`inline-flex items-center gap-1 mt-1 text-[10px] font-semibold ${
                verificado ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {verificado ? <BadgeCheck className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
              {verificado ? 'WhatsApp verificado' : 'WhatsApp pendiente de verificación'}
            </span>
          </div>
        </div>

        <div className="text-[11px] text-zinc-500 sm:text-right">
          <p>Miembro desde {formatDate(perfil?.created_at)}</p>
          {email && <p className="mt-0.5">{email}</p>}
        </div>
      </div>

      <form
        onSubmit={guardarPerfil}
        className="glass-panel rounded-2xl border border-white/10 p-5 flex flex-col gap-4"
      >
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <UserRound className="w-4 h-4 text-brand-400" />
          Datos comerciales
        </h2>

        <div>
          <label className="block text-xs font-semibold text-zinc-300 mb-1">
            Nombre comercial *
          </label>
          <input
            type="text"
            value={nombre}
            onChange={(event) => setNombre(event.target.value)}
            maxLength={80}
            className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
          />
          <p className="text-[10px] text-zinc-500 mt-1">
            Este nombre aparece en tus anuncios y en los comentarios que respondas.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-300 mb-1">
            ¿A quién van dirigidos tus servicios?
          </label>
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-dark-900 p-1 max-w-sm">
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
          </div>
          <p className="text-[10px] text-zinc-500 mt-1">
            Se usará por defecto en tus nuevos anuncios. También puedes cambiarlo en cada publicación.
          </p>
        </div>

        {perfilError && <p className="text-xs text-rose-400">{perfilError}</p>}
        {perfilOk && (
          <p className="text-xs text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> {perfilOk}
          </p>
        )}

        <button
          type="submit"
          disabled={guardandoPerfil}
          className="self-start inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold disabled:opacity-50"
        >
          {guardandoPerfil ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Guardar nombre comercial
        </button>
      </form>

      <div className="glass-panel rounded-2xl border border-white/10 p-5 flex flex-col gap-4">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-emerald-400" />
          Celular de contacto y acceso
        </h2>

        <div className="rounded-xl bg-dark-900/60 border border-white/5 p-3 text-xs text-zinc-400">
          Celular actual: <span className="text-white font-semibold">{perfil?.telefono || 'No registrado'}</span>
          {verificado ? (
            <span className="ml-2 text-emerald-400 font-semibold">Verificado</span>
          ) : (
            <span className="ml-2 text-amber-400 font-semibold">Sin verificar</span>
          )}
        </div>

        {!otpPaso ? (
          <>
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">
                Nuevo número de celular (9 dígitos)
              </label>
              <input
                type="tel"
                value={nuevoTelefono}
                onChange={(event) => setNuevoTelefono(event.target.value)}
                placeholder="Ej. 935910409"
                className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500"
              />
            </div>

            <button
              type="button"
              onClick={solicitarOtp}
              disabled={enviandoOtp}
              className="self-start inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
            >
              {enviandoOtp ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <MessageCircle className="w-4 h-4" />
              )}
              Enviar código por WhatsApp
            </button>
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-zinc-300">
              Ingresa el código de 6 dígitos que enviamos al{' '}
              <span className="font-semibold text-white">{nuevoTelefono}</span>.
            </p>
            {otpDebug && (
              <p className="text-[11px] text-amber-300">
                Modo desarrollo, código: <span className="font-mono font-bold">{otpDebug}</span>
              </p>
            )}
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpCodigo}
              onChange={(event) => setOtpCodigo(event.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              className="w-40 bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-center text-sm tracking-[0.4em] text-white focus:outline-none focus:border-brand-500"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={verificarOtp}
                disabled={verificandoOtp}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {verificandoOtp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Verificar y actualizar
              </button>
              <button
                type="button"
                onClick={() => {
                  setOtpPaso(false);
                  setOtpCodigo('');
                  setOtpDebug('');
                }}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 text-xs font-semibold"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {telefonoError && <p className="text-xs text-rose-400">{telefonoError}</p>}
        {telefonoOk && (
          <p className="text-xs text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> {telefonoOk}
          </p>
        )}

        <p className="text-[10px] text-zinc-500">
          Tu celular es también tu usuario de acceso. Al cambiarlo, deberás iniciar sesión con el
          nuevo número.
        </p>
      </div>

      <form
        onSubmit={cambiarClave}
        className="glass-panel rounded-2xl border border-white/10 p-5 flex flex-col gap-4"
      >
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-amber-400" />
          Seguridad
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Contraseña actual *
            </label>
            <input
              type="password"
              value={claveActual}
              onChange={(event) => setClaveActual(event.target.value)}
              autoComplete="current-password"
              className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Nueva contraseña *
            </label>
            <input
              type="password"
              value={claveNueva}
              onChange={(event) => setClaveNueva(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Repetir nueva contraseña *
            </label>
            <input
              type="password"
              value={claveConfirmar}
              onChange={(event) => setClaveConfirmar(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-500"
            />
          </div>
        </div>

        {claveError && <p className="text-xs text-rose-400">{claveError}</p>}
        {claveOk && (
          <p className="text-xs text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> {claveOk}
          </p>
        )}

        <button
          type="submit"
          disabled={cambiandoClave}
          className="self-start inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold disabled:opacity-50"
        >
          {cambiandoClave ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
          Cambiar contraseña
        </button>
      </form>
    </div>
  );
}
