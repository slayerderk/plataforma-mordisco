-- Campos opcionales para anuncios (referencia de ubicación presencial y talla/estatura)
-- Ejecutar en Supabase SQL Editor.

alter table public.anuncios
  add column if not exists referencia_ubicacion text,
  add column if not exists talla text;

comment on column public.anuncios.referencia_ubicacion is 'Referencia de ubicación (solo presencial), texto libre, máx. 60 caracteres.';
comment on column public.anuncios.talla is 'Talla o estatura opcional, ej. 162cm.';
