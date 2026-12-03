'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, LogIn, UserPlus, ShieldCheck, KeyRound, Send, MessageCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { normalizarTelefonoPeru } from '@/lib/whatsapp';
import { getAdminPhone } from '@/lib/auth-telefono';

export default function LoginForm({
  initialError,
  initialMode,
  nextPath,
}: {
  initialError: string;
  initialMode: 'login' | 'register';
  nextPath: string;
}) {
  const router = useRouter();
  const supabase = createClient();

  const isAdminFlow = nextPath.startsWith('/admin');
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [nombreComercial, setNombreComercial] = useState('');
  const [publicoObjetivo, setPublicoObjetivo] = useState<'hombres' | 'mujeres'>('hombres');
  const [error, setError] = useState(initialError);
  const [loading, setLoading] = useState(false);

  // Verificación OTP obligatoria (registro o primer acceso sin verificar)
  const [otpPaso, setOtpPaso] = useState(false);
  const [otpCodigo, setOtpCodigo] = useState('');
  const [otpDebugCode, setOtpDebugCode] = useState('');
  const [otpEnviando, setOtpEnviando] = useState(false);
  const [telefonoPendiente, setTelefonoPendiente] = useState('');

  // Recuperación de contraseña
  const [recuperando, setRecuperando] = useState(false);
  const [recPaso, setRecPaso] = useState<'solicitar' | 'confirmar'>('solicitar');
  const [recCodigo, setRecCodigo] = useState('');
  const [recNuevaClave, setRecNuevaClave] = useState('');
  const [recDebugCode, setRecDebugCode] = useState('');

  const telefonoValido = (valor: string) => {
    const telefono = normalizarTelefonoPeru(valor);
    return /^51\d{9}$/.test(telefono) ? `+${telefono}` : null;
  };

  const finishLogin = async (userId?: string, forceAdmin = false) => {
    let id = userId;

    if (!id) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      id = user?.id;
    }

    if (!id) {
      setError('No se pudo confirmar tu sesión. Vuelve a ingresar.');
      return false;
    }

    if (isAdminFlow || forceAdmin) {
      const { data: perfil, error: perfilError } = await supabase
        .from('perfiles')
        .select('rol')
        .eq('id', id)
        .maybeSingle();

      if (perfilError || perfil?.rol !== 'admin') {
        await supabase.auth.signOut();
        setError('Esta cuenta no tiene permisos de administrador.');
        return false;
      }
    } else {
      const { data: perfil } = await supabase
        .from('perfiles')
        .select('telefono_verificado')
        .eq('id', id)
        .maybeSingle();

      if (!perfil?.telefono_verificado) {
        setError('Debes verificar tu WhatsApp antes de continuar.');
        return false;
      }
    }

    router.replace(forceAdmin && !isAdminFlow ? '/admin' : nextPath);
    router.refresh();
    return true;
  };

  const solicitarOtp = async (telefono: string, nombre?: string) => {
    setOtpEnviando(true);
    setError('');

    try {
      const response = await fetch('/api/otp/solicitar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telefono, nombre: nombre || '' }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.ok) {
        setError(data?.error || 'No se pudo enviar el código por WhatsApp.');
        return false;
      }

      setTelefonoPendiente(telefono);
      setOtpPaso(true);
      setOtpCodigo('');
      setOtpDebugCode(data.debugCode || '');

      if (data.warning) setError(data.warning);
      return true;
    } catch {
      setError('No se pudo enviar el código por WhatsApp.');
      return false;
    } finally {
      setOtpEnviando(false);
    }
  };

  const verificarOtp = async () => {
    setError('');

    if (!/^\d{6}$/.test(otpCodigo)) {
      setError('Ingresa el código de 6 dígitos.');
      return false;
    }

    try {
      const response = await fetch('/api/otp/verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo: otpCodigo }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.ok) {
        setError(data?.error || 'El código es incorrecto.');
        return false;
      }

      setOtpPaso(false);
      setOtpCodigo('');
      setOtpDebugCode('');
      return finishLogin();
    } catch {
      setError('No se pudo verificar el código.');
      return false;
    }
  };

  const hacerLogin = async (telefono: string, clave: string, asAdmin = false) => {
    const { data, error: authError } = await supabase.auth.signInWithPassword({
      phone: telefono,
      password: clave,
    });

    if (authError || !data.user) {
      setError(
        isAdminFlow || asAdmin
          ? 'Usuario o contraseña incorrectos.'
          : 'Celular o contraseña incorrectos.'
      );
      return false;
    }

    if (isAdminFlow || asAdmin) {
      return finishLogin(data.user.id, asAdmin);
    }

    const { data: perfil } = await supabase
      .from('perfiles')
      .select('telefono_verificado, telefono')
      .eq('id', data.user.id)
      .maybeSingle();

    if (perfil?.telefono_verificado) {
      return finishLogin(data.user.id);
    }

    // Cuenta nueva o pendiente: exigir OTP antes de dejarla pasar.
    const telefonoOtp = (data.user.phone || perfil?.telefono || telefono).replace(/\D/g, '');
    await solicitarOtp(telefonoOtp, nombreComercial || undefined);
    return false;
  };

  const handleRecuperacion = async () => {
    setError('');
    setLoading(true);

    try {
      if (recPaso === 'solicitar') {
        const telefono = telefonoValido(usuario);
        if (!telefono) {
          setError('Ingresa tu número de celular de 9 dígitos.');
          return;
        }

        const response = await fetch('/api/auth/recuperar/solicitar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ telefono }),
        });
        const data = await response.json();

        if (!response.ok || !data?.ok) {
          setError(data?.error || 'No se pudo enviar el código.');
          return;
        }

        setRecDebugCode(data.debugCode || '');
        setRecPaso('confirmar');
        return;
      }

      const telefono = telefonoValido(usuario);
      if (!telefono) {
        setError('Ingresa tu número de celular de 9 dígitos.');
        return;
      }

      const response = await fetch('/api/auth/recuperar/confirmar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telefono,
          codigo: recCodigo,
          nueva_clave: recNuevaClave,
        }),
      });
      const data = await response.json();

      if (!response.ok || !data?.ok) {
        setError(data?.error || 'No se pudo cambiar la contraseña.');
        return;
      }

      setPassword(recNuevaClave);
      setRecuperando(false);
      setRecPaso('solicitar');
      setRecCodigo('');
      setRecNuevaClave('');
      setRecDebugCode('');
      await hacerLogin(telefono, recNuevaClave);
    } catch {
      setError('No se pudo completar la recuperación. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (otpPaso) {
      setLoading(true);
      await verificarOtp();
      setLoading(false);
      return;
    }

    if (recuperando) {
      await handleRecuperacion();
      return;
    }

    setError('');
    setLoading(true);

    try {
      const esUsuarioAdmin = /^admin$/i.test(usuario.trim());

      if (mode === 'register') {
        if (esUsuarioAdmin) {
          setError('El usuario "admin" ya existe. Cambia a "Iniciar sesión" para ingresar.');
          return;
        }

        const telefono = telefonoValido(usuario);
        if (!telefono) {
          setError('Ingresa un número de celular peruano válido (9 dígitos).');
          return;
        }

        const response = await fetch('/api/ofertante/registro', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            telefono,
            password,
            nombre_comercial: nombreComercial.trim(),
            publico_objetivo: publicoObjetivo,
          }),
        });
        const data = await response.json();

        if (!response.ok || !data?.ok) {
          setError(data?.error || 'No se pudo crear la cuenta.');
          return;
        }
      }

      const telefono = esUsuarioAdmin ? getAdminPhone() : telefonoValido(usuario);

      if (!telefono) {
        const expected = isAdminFlow
          ? 'el usuario "admin"'
          : 'un número de celular peruano (9 dígitos) o "admin"';
        setError(`Ingresa ${expected}.`);
        return;
      }

      await hacerLogin(telefono, password, esUsuarioAdmin);
    } catch {
      setError('No se pudo iniciar sesión. Intenta nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  const volverAlLogin = () => {
    setRecuperando(false);
    setRecPaso('solicitar');
    setError('');
    setRecDebugCode('');
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Volver al inicio</span>
      </Link>

      <div className="glass-panel p-6 md:p-8 rounded-2xl border border-white/10">
        <div className="flex items-center gap-2 mb-2">
          {isAdminFlow ? (
            <ShieldCheck className="w-6 h-6 text-amber-400" />
          ) : otpPaso ? (
            <MessageCircle className="w-6 h-6 text-emerald-400" />
          ) : recuperando ? (
            <KeyRound className="w-6 h-6 text-brand-400" />
          ) : mode === 'register' ? (
            <UserPlus className="w-6 h-6 text-brand-400" />
          ) : (
            <LogIn className="w-6 h-6 text-brand-400" />
          )}
          <h1 className="text-xl font-extrabold text-white">
            {isAdminFlow
              ? 'Acceso administrativo'
              : otpPaso
                ? 'Verifica tu WhatsApp'
                : recuperando
                  ? 'Recuperar contraseña'
                  : mode === 'register'
                    ? 'Crear cuenta de ofertante'
                    : 'Acceso de ofertante'}
          </h1>
        </div>
        <p className="text-xs text-zinc-400 mb-6">
          {isAdminFlow
            ? 'Ingresa con el usuario administrador autorizado.'
            : otpPaso
              ? `Enviamos un código de 6 dígitos al WhatsApp ${telefonoPendiente ? `+${telefonoPendiente}` : ''}.`
              : recuperando
                ? 'Te enviaremos un código temporal por WhatsApp para cambiar tu contraseña.'
                : 'Tu celular es tu usuario. No necesitas correo ni DNI.'}
        </p>

        {!isAdminFlow && !recuperando && !otpPaso && (
          <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-dark-900 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                mode === 'login' ? 'bg-brand-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                mode === 'register' ? 'bg-brand-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Crear cuenta
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {otpPaso ? (
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Código de 6 dígitos</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpCodigo}
                onChange={(e) => setOtpCodigo(e.target.value.replace(/\D/g, ''))}
                autoFocus
                className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-sm tracking-[0.3em] text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500"
                placeholder="000000"
              />
              {otpDebugCode && (
                <p className="mt-2 text-[11px] text-amber-400">
                  Código de prueba (solo desarrollo): <span className="font-mono">{otpDebugCode}</span>
                </p>
              )}
            </div>
          ) : (
            <>
              {!isAdminFlow && mode === 'register' && !recuperando && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">Nombre comercial</label>
                    <input
                      type="text"
                      value={nombreComercial}
                      onChange={(e) => setNombreComercial(e.target.value)}
                      autoComplete="name"
                      className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500"
                      placeholder="Ej. Luna M."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">
                      ¿A quién van dirigidos tus servicios?
                    </label>
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-dark-900 p-1">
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
                    <p className="mt-1.5 text-[10px] text-zinc-500">
                      Podrás cambiarlo después desde tu perfil y en cada anuncio.
                    </p>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  {isAdminFlow
                    ? 'Usuario'
                    : mode === 'login' && !recuperando
                      ? 'Número de celular o usuario'
                      : 'Número de celular'}
                </label>
                <input
                  type="text"
                  inputMode={isAdminFlow || (mode === 'login' && !recuperando) ? 'text' : 'tel'}
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  autoComplete="username"
                  className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500"
                  placeholder={
                    isAdminFlow
                      ? 'admin'
                      : mode === 'login' && !recuperando
                        ? '987654321 o admin'
                        : '987654321'
                  }
                />
              </div>

              {!recuperando && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">Contraseña</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    required
                    className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500"
                    placeholder="********"
                  />
                </div>
              )}

              {recuperando && recPaso === 'confirmar' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">Código de 6 dígitos</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={recCodigo}
                      onChange={(e) => setRecCodigo(e.target.value.replace(/\D/g, ''))}
                      className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500 tracking-widest"
                      placeholder="000000"
                    />
                    {recDebugCode && (
                      <p className="mt-2 text-[11px] text-amber-400">
                        Código de prueba (solo desarrollo): <span className="font-mono">{recDebugCode}</span>
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-300 mb-1">Nueva contraseña</label>
                    <input
                      type="password"
                      value={recNuevaClave}
                      onChange={(e) => setRecNuevaClave(e.target.value)}
                      autoComplete="new-password"
                      required
                      className="w-full bg-dark-900 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500"
                      placeholder="********"
                    />
                  </div>
                </>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={loading || otpEnviando}
            className="mt-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white text-sm font-bold transition-colors"
          >
            {loading || otpEnviando ? (
              <span>Procesando...</span>
            ) : otpPaso ? (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Verificar y continuar</span>
              </>
            ) : recuperando ? (
              <>
                <Send className="w-4 h-4" />
                <span>{recPaso === 'solicitar' ? 'Enviar código' : 'Cambiar contraseña'}</span>
              </>
            ) : mode === 'register' ? (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Crear cuenta</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>Ingresar</span>
              </>
            )}
          </button>
        </form>

        {otpPaso && (
          <div className="mt-4 flex flex-col items-center gap-2 text-center">
            <button
              type="button"
              onClick={() => solicitarOtp(telefonoPendiente, nombreComercial || undefined)}
              disabled={otpEnviando}
              className="text-xs text-brand-400 hover:text-brand-300 disabled:opacity-50 transition-colors"
            >
              {otpEnviando ? 'Enviando...' : 'Reenviar código'}
            </button>
            <button
              type="button"
              onClick={() => {
                setOtpPaso(false);
                setOtpCodigo('');
                setOtpDebugCode('');
                setError('');
              }}
              className="text-xs text-zinc-400 hover:text-white transition-colors"
            >
              Volver
            </button>
          </div>
        )}

        {!isAdminFlow && !otpPaso && (
          <div className="mt-4 text-center">
            {recuperando ? (
              <button
                type="button"
                onClick={volverAlLogin}
                className="text-xs text-zinc-400 hover:text-white transition-colors"
              >
                Volver a iniciar sesión
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setRecuperando(true);
                  setRecPaso('solicitar');
                  setError('');
                }}
                className="text-xs text-brand-400 hover:text-brand-300 transition-colors"
              >
                Olvidé mi contraseña
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
