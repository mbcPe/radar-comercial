/** Cookie cifrada que acompaña el ida y vuelta a Microsoft (10 minutos). */

import { BASE, type Origen } from './config';

export const COOKIE_FLUJO = 'correo_flujo';
export const AAD_FLUJO = 'correo-flujo';
export const VIGENCIA_S = 600;

export type Flujo = { state: string; verificador: string; nonce: string; email: string; vence: number };

export function cookieFlujo(valor: string, o: Origen): string {
  const maxAge = valor ? VIGENCIA_S : 0;
  const seguro = o.local ? '' : '; Secure';
  return `${COOKIE_FLUJO}=${valor}; Path=${BASE}/api/correo; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${seguro}`;
}

export function leerCookie(req: Request): string | null {
  for (const par of (req.headers.get('cookie') ?? '').split(';')) {
    const [nombre, ...valor] = par.trim().split('=');
    if (nombre === COOKIE_FLUJO) return valor.join('=') || null;
  }
  return null;
}

export function redirigir(destino: string, cookie?: string): Response {
  const headers = new Headers({ Location: destino, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  if (cookie) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 302, headers });
}
