'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MapPin, Search, X } from 'lucide-react';
import { normalizarTexto, type UbigeoLevel, type UbigeoOption } from '@/lib/ubigeo';

const LEVEL_LABEL: Record<UbigeoLevel, string> = {
  departamento: 'Departamento',
  provincia: 'Provincia',
  distrito: 'Distrito',
};

const LEVEL_STYLE: Record<UbigeoLevel, string> = {
  departamento: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  provincia: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  distrito: 'bg-brand-500/15 text-brand-300 border-brand-500/30',
};

export default function LocationCombobox({
  options,
  value,
  onChange,
  loading = false,
  error = '',
  onlyLevel,
  placeholder = 'Ubicación: distrito, provincia o departamento...',
}: {
  options: UbigeoOption[];
  value: UbigeoOption | null;
  onChange: (option: UbigeoOption | null) => void;
  loading?: boolean;
  error?: string;
  onlyLevel?: UbigeoLevel;
  placeholder?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(value?.path || '');
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);

  useEffect(() => {
    if (!open) setQuery(value?.path || '');
  }, [value?.path, open]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery(value?.path || '');
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [value?.path]);

  const baseOptions = useMemo(
    () => (onlyLevel ? options.filter((option) => option.level === onlyLevel) : options),
    [options, onlyLevel]
  );

  const matches = useMemo(() => {
    const normalized = normalizarTexto(query);
    const tokens = normalized.split(' ').filter(Boolean);

    const base = tokens.length === 0
      ? onlyLevel
        ? []
        : options.filter((option) => option.level === 'departamento')
      : baseOptions.filter((option) => tokens.every((token) => option.searchText.includes(token)));

    const scored = base
      .map((option) => {
        const optionName = normalizarTexto(option.name);
        const optionPath = normalizarTexto(option.path);
        let score = 5;

        if (tokens.length > 0) {
          if (optionName === normalized) score = 0;
          else if (optionName.startsWith(normalized)) score = 1;
          else if (optionPath.startsWith(normalized)) score = 2;
          else if (tokens.every((token) => optionName.includes(token))) score = 3;
          else score = 4;
          // Prioriza distritos cuando el usuario busca un nombre concreto
          if (option.level === 'distrito') score -= 0.5;
          if (option.level === 'provincia') score -= 0.2;
        } else {
          score = option.level === 'departamento' ? 0 : 1;
        }

        return { option, score };
      })
      .sort((a, b) => a.score - b.score || a.option.path.localeCompare(b.option.path, 'es'));

    return scored.slice(0, 15).map((item) => item.option);
  }, [baseOptions, onlyLevel, options, query]);

  const selectOption = (option: UbigeoOption) => {
    setQuery(option.path);
    setOpen(false);
    setHighlighted(0);
    onChange(option);
  };

  const clear = () => {
    setQuery('');
    setOpen(false);
    onChange(null);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder={placeholder}
          onChange={(event) => {
            const next = event.target.value;
            setQuery(next);
            setOpen(true);
            setHighlighted(0);
            if (value && next !== value.path) onChange(null);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setOpen(true);
              setHighlighted((prev) => Math.min(prev + 1, Math.max(matches.length - 1, 0)));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setHighlighted((prev) => Math.max(prev - 1, 0));
            } else if (event.key === 'Enter' && open && matches[highlighted]) {
              event.preventDefault();
              selectOption(matches[highlighted]);
            } else if (event.key === 'Escape') {
              setOpen(false);
              setQuery(value?.path || '');
            }
          }}
          className="w-full bg-dark-900 border border-white/10 rounded-xl pl-10 pr-20 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-brand-500 transition-colors"
          aria-autocomplete="list"
          aria-expanded={open}
        />

        <div className="absolute right-2.5 top-2 flex items-center gap-1">
          {(query || value) && (
            <button
              type="button"
              onClick={clear}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Limpiar ubicación"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Mostrar ubicaciones"
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute z-40 mt-2 w-full rounded-xl border border-white/10 bg-dark-950/98 backdrop-blur-xl shadow-2xl shadow-black/50 overflow-hidden">
          {loading ? (
            <div className="px-4 py-3 text-xs text-zinc-400">Cargando ubicaciones...</div>
          ) : error ? (
            <div className="px-4 py-3 text-xs text-rose-400">{error}</div>
          ) : matches.length === 0 ? (
            <div className="px-4 py-3 text-xs text-zinc-400">
              {onlyLevel && !normalizarTexto(query)
                ? `Escribe el nombre del ${LEVEL_LABEL[onlyLevel].toLowerCase()}...`
                : 'No encontré esa ubicación. Prueba con otro distrito, provincia o departamento.'}
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto py-1">
              <div className="px-4 pt-2 pb-1 text-[10px] uppercase tracking-wider font-bold text-zinc-500">
                {!normalizarTexto(query)
                  ? onlyLevel
                    ? `${LEVEL_LABEL[onlyLevel]}s`
                    : 'Departamentos'
                  : `${matches.length} ubicaciones encontradas`}
              </div>
              {matches.map((option, index) => (
                <button
                  key={`${option.level}-${option.id}`}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectOption(option)}
                  onMouseEnter={() => setHighlighted(index)}
                  className={`w-full px-3 py-2.5 text-left flex items-center gap-2.5 transition-colors ${
                    highlighted === index ? 'bg-brand-500/15' : 'hover:bg-white/5'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-semibold text-white truncate">{option.path}</span>
                    <span className="block text-[10px] text-zinc-500 truncate">
                      {LEVEL_LABEL[option.level]}
                      {option.level !== 'departamento' && option.departmentId
                        ? ' · Perú'
                        : ''}
                    </span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase flex-shrink-0 ${LEVEL_STYLE[option.level]}`}
                  >
                    {option.level === 'departamento'
                      ? 'Dep.'
                      : option.level === 'provincia'
                        ? 'Prov.'
                        : 'Dist.'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <p className="text-[10px] text-zinc-500 mt-1.5">
        {onlyLevel ? (
          <>
            Escribe el nombre del {LEVEL_LABEL[onlyLevel].toLowerCase()} y selecciona una opción de
            la lista.
          </>
        ) : (
          <>
            Escribe un distrito, provincia o departamento (ej.{' '}
            <span className="text-zinc-300 font-semibold">Pillco Marca</span> o{' '}
            <span className="text-zinc-300 font-semibold">Huánuco</span>) y verás las opciones con su
            ruta completa.
          </>
        )}
      </p>
    </div>
  );
}
