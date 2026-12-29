/**
 * Lo común de las rutas /api/correo: configuración, host permitido y persona.
 *
 * Variables (todo queda apagado mientras falte alguna):
 * - MS_TENANT_ID, MS_CLIENT_ID: en wrangler.jsonc.
 * - MS_CLIENT_SECRET, CORREO_CLAVE: secretos (`npx wrangler secret put NOMBRE`).
 *   CORREO_CLAVE son 32 bytes en base64 (`openssl rand -base64 32`).
 */

import { getCloudflareContext } from '@opennextjs/cloudflare';
import { baseDatos, emailDelUsuario } from '@/lib/servidor/identidad';
import { claveValida } from './cifrado';

export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** Únicos hosts desde los que se arma la URL de retorno de Microsoft. */
const HOSTS = ['crm.mbc-latam.com', 'comercial.mbc-latam.com'];

export type Origen = { origen: string; host: string; local: boolean };

export function origenPermitido(req: Request): Origen | null {
  const host = (req.headers.get('host') ?? '').toLowerCase();
  const partes = host.match(/^([a-z0-9.-]+)(:\d{1,5})?$/);
  if (!partes) return null;
  const [, nombre, puerto] = partes;
  if (nombre === 'localhost') return { origen: `http://${host}`, host, local: true };
  if (HOSTS.includes(nombre) && (!puerto || puerto === ':443')) {
    return { origen: `https://${nombre}`, host: nombre, local: false };
  }
  return null;
}

export const urlRetorno = (o: Origen) => `${o.origen}${BASE}/api/correo/retorno`;

export type Config = {
  tenant: string;
  clientId: string;
  secreto: string;
  clave: string;
  login: string;
  graph: string;
};

function variable(nombre: string): string {
  const env = getCloudflareContext().env as unknown as Record<string, string | undefined>;
  return (env[nombre] || process.env[nombre] || '').trim();
}

/** null = sin configurar. Solo un tenant concreto: 'common' u 'organizations' no valen. */
export function configCorreo(o: Origen | null): Config | null {
  const tenant = variable('MS_TENANT_ID').toLowerCase();
  const clientId = variable('MS_CLIENT_ID');
  const secreto = variable('MS_CLIENT_SECRET');
  const clave = variable('CORREO_CLAVE');
  const esIdDeTenant = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(tenant);
  if (!esIdDeTenant || !clientId || !secreto || !claveValida(clave)) return null;

  // Las direcciones de Microsoft solo se pueden cambiar en localhost (pruebas)
  const prueba = (nombre: string) => (o?.local ? variable(nombre) : '');
  return {
    tenant,
    clientId,
    secreto,
    clave,
    login: prueba('MS_LOGIN_BASE') || 'https://login.microsoftonline.com',
    graph: prueba('MS_GRAPH_BASE') || 'https://graph.microsoft.com',
  };
}

export type Persona = { id: string; email: string };

/** Identidad verificada + usuario activo del CRM. null = no pasa (falla cerrada). */
export async function personaConectada(req: Request): Promise<Persona | null> {
  try {
    const email = await emailDelUsuario(req);
    const fila = await baseDatos()
      .prepare('SELECT id FROM managers WHERE email = ? COLLATE NOCASE AND activo = 1')
      .bind(email)
      .first<{ id: string }>();
    return fila ? { id: fila.id, email } : null;
  } catch {
    return null;
  }
}

/** Respuesta JSON que nadie debe guardar en caché. */
export const responder = (cuerpo: unknown, status = 200) =>
  Response.json(cuerpo, { status, headers: { 'Cache-Control': 'no-store' } });
