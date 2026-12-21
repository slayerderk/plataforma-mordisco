// Borra usuarios y datos de prueba, conservando catálogos (ubigeo, planes,
// etiquetas y configuración). Uso:
//   node scripts/vaciar_todo.mjs             -> solo muestra qué borraría
//   node scripts/vaciar_todo.mjs --confirmar -> ejecuta el borrado
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(file) {
  try {
    const out = {};
    for (const line of readFileSync(resolve(file), 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (match) out[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
    return out;
  } catch {
    return {};
  }
}

const env = {
  ...loadEnvFile('.env'),
  ...loadEnvFile('.env.local'),
  ...process.env,
};

const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL;
const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error('Falta NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local');
  process.exit(1);
}

const confirmar = process.argv.includes('--confirmar');
const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Orden seguro por dependencias (hijos primero).
const tablas = [
  { nombre: 'anuncio_likes', filtro: ['id', 'is', null] },
  { nombre: 'comentarios', filtro: ['id', 'is', null] },
  { nombre: 'favoritos', filtro: ['id', 'is', null] },
  { nombre: 'anuncio_visitas', filtro: ['id', 'is', null] },
  { nombre: 'anuncio_etiquetas', filtro: ['anuncio_id', 'is', null] },
  { nombre: 'comprobantes', filtro: ['id', 'is', null] },
  { nombre: 'pagos', filtro: ['id', 'is', null] },
  { nombre: 'anuncios', filtro: ['id', 'is', null] },
  { nombre: 'recuperaciones_clave', filtro: ['telefono', 'is', null] },
  { nombre: 'perfiles', filtro: ['id', 'is', null] },
  { nombre: 'cupones', filtro: ['id', 'is', null] },
];

function esTablaInexistente(mensaje = '') {
  return /could not find the table|does not exist|schema cache/i.test(mensaje);
}

async function contar(tabla, filtro) {
  const { count, error } = await supabase
    .from(tabla)
    .select('*', { count: 'exact', head: true })
    .not(...filtro);

  if (error) {
    if (esTablaInexistente(error.message)) return { missing: true };
    return { error: error.message };
  }
  return { count: count || 0 };
}

async function borrar(tabla, filtro) {
  const { error } = await supabase.from(tabla).delete().not(...filtro);
  if (error) {
    if (esTablaInexistente(error.message)) return { missing: true };
    return { error: error.message };
  }
  return { ok: true };
}

async function listarUsuarios() {
  const todos = [];
  let page = 1;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return { error: error.message };
    todos.push(...(data?.users || []));
    if (!data?.users || data.users.length < 200) break;
    page += 1;
  }

  return { users: todos };
}

async function borrarUsuarios() {
  const { users, error } = await listarUsuarios();
  if (error) return { error };

  let borrados = 0;
  for (const user of users) {
    const { error: deleteError } = await supabase.auth.admin.deleteUser(user.id);
    if (!deleteError) borrados += 1;
  }

  return { borrados, total: users.length };
}

async function listarArchivos(bucket, prefijo = '') {
  const { data, error } = await supabase.storage.from(bucket).list(prefijo, { limit: 1000 });
  if (error) return { error: error.message };

  const archivos = [];
  for (const item of data || []) {
    const ruta = prefijo ? `${prefijo}/${item.name}` : item.name;
    if (item.id === null) {
      const sub = await listarArchivos(bucket, ruta);
      if (sub.error) return sub;
      archivos.push(...sub.archivos);
    } else {
      archivos.push(ruta);
    }
  }

  return { archivos };
}

async function vaciarBucket(bucket) {
  const { archivos, error } = await listarArchivos(bucket);
  if (error) return { error };

  let borrados = 0;
  for (let i = 0; i < archivos.length; i += 100) {
    const lote = archivos.slice(i, i + 100);
    const { error: removeError } = await supabase.storage.from(bucket).remove(lote);
    if (!removeError) borrados += lote.length;
  }

  return { borrados };
}

console.log(confirmar ? 'EJECUTANDO BORRADO...' : 'SIMULACIÓN (no se borra nada)');
console.log('');

for (const { nombre, filtro } of tablas) {
  const { count, error, missing } = await contar(nombre, filtro);
  console.log(
    `${nombre.padEnd(22)} ${
      missing ? 'no existe' : error ? `ERROR: ${error}` : `${count} fila(s)`
    }`
  );
}

const { users, error: errorUsuarios } = await listarUsuarios();
console.log(`${'auth.users'.padEnd(22)} ${errorUsuarios ? `ERROR: ${errorUsuarios}` : `${users.length} usuario(s)`}`);

for (const bucket of ['anuncios', 'comprobantes']) {
  const { archivos, error } = await listarArchivos(bucket);
  console.log(`${`storage:${bucket}`.padEnd(22)} ${error ? `ERROR: ${error}` : `${archivos.length} archivo(s)`}`);
}

if (!confirmar) {
  console.log('\nPara ejecutar el borrado: node scripts/vaciar_todo.mjs --confirmar');
  process.exit(0);
}

console.log('\nBorrando datos...');

for (const { nombre, filtro } of tablas) {
  const { error, missing } = await borrar(nombre, filtro);
  if (error) {
    console.error(`✗ ${nombre}: ${error}`);
    process.exit(1);
  }
  console.log(missing ? `- ${nombre} (no existe)` : `✓ ${nombre}`);
}

const { borrados, total, error: errorBorradoUsuarios } = await borrarUsuarios();
if (errorBorradoUsuarios) {
  console.error(`✗ auth.users: ${errorBorradoUsuarios}`);
  process.exit(1);
}
console.log(`✓ auth.users (${borrados}/${total})`);

for (const bucket of ['anuncios', 'comprobantes']) {
  const { borrados: archivosBorrados, error } = await vaciarBucket(bucket);
  if (error) {
    console.error(`✗ storage:${bucket}: ${error}`);
    process.exit(1);
  }
  console.log(`✓ storage:${bucket} (${archivosBorrados} archivo(s))`);
}

console.log('\nListo. La base quedó sin usuarios ni datos; catálogos conservados.');
console.log('Recrea el admin con: npm run crear:admin');
