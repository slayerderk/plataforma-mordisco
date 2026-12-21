// Crea el usuario administrador con login por celular:
//   usuario: admin  ->  celular NEXT_PUBLIC_ADMIN_PHONE (+51900000000 por defecto)
//   clave:   ADMIN_PASSWORD o "Mordisco.*" por defecto
// Uso: npm run crear:admin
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

const adminPhone = env.NEXT_PUBLIC_ADMIN_PHONE || '+51900000000';
const adminPassword = env.ADMIN_PASSWORD || 'Mordisco.*';

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: usuarios, error: errorLista } = await supabase.auth.admin.listUsers({
  page: 1,
  perPage: 1000,
});

if (errorLista) {
  console.error('No se pudo listar usuarios:', errorLista.message);
  process.exit(1);
}

let admin = usuarios.users.find(
  (u) => (u.phone || '').replace(/\D/g, '') === adminPhone.replace(/\D/g, '')
);

if (!admin) {
  const { data, error } = await supabase.auth.admin.createUser({
    phone: adminPhone,
    password: adminPassword,
    phone_confirm: true,
    user_metadata: { nombre_comercial: 'Administrador' },
  });

  if (error) {
    console.error('No se pudo crear el admin:', error.message);
    process.exit(1);
  }

  admin = data.user;
} else {
  const { error } = await supabase.auth.admin.updateUserById(admin.id, {
    password: adminPassword,
  });

  if (error) {
    console.error('No se pudo actualizar la clave del admin:', error.message);
    process.exit(1);
  }
}

const { error: errorPerfil } = await supabase.from('perfiles').upsert(
  {
    id: admin.id,
    nombre_comercial: 'Administrador',
    telefono: adminPhone.replace('+', ''),
    telefono_verificado: true,
    rol: 'admin',
  },
  { onConflict: 'id' }
);

if (errorPerfil) {
  console.error('No se pudo crear el perfil admin:', errorPerfil.message);
  process.exit(1);
}

console.log(`Admin listo. Usuario: admin | Celular: ${adminPhone}`);
console.log('Ingresa con usuario "admin" y la clave configurada.');
