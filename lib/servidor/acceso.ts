/** Quién llama a /api/negocios y /api/duplicados, y si la petición sale de la propia app. */

import { baseDatos } from './identidad';
import { origenPermitido, personaConectada, responder } from './correo/config';

export type Usuario = { id: string; admin: boolean };

/** Error con un mensaje que la persona puede leer. */
export class Rechazo extends Error {
  constructor(mensaje: string, readonly status = 400) {
    super(mensaje);
  }
}

export async function usuarioDe(req: Request): Promise<Usuario> {
  const p = await personaConectada(req);
  if (!p) throw new Rechazo('No pudimos confirmar tu identidad. Vuelve a entrar.', 401);
  const fila = await baseDatos().prepare('SELECT es_admin FROM managers WHERE id = ?').bind(p.id).first<{ es_admin: number }>();
  return { id: p.id, admin: fila?.es_admin === 1 };
}

export async function cuerpoDe(req: Request): Promise<Record<string, unknown>> {
  const o = origenPermitido(req);
  if (!o || req.headers.get('origin') !== o.origen) throw new Rechazo('Petición no permitida.', 403);
  const c: unknown = await req.json().catch(() => null);
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Rechazo('La petición llegó incompleta.');
  return c as Record<string, unknown>;
}

/** Ejecuta y convierte los errores en { error }. Los internos no se muestran: quedan en el log. */
export async function atender(donde: string, fn: () => Promise<unknown>): Promise<Response> {
  try {
    return responder(await fn());
  } catch (e) {
    if (e instanceof Rechazo) return responder({ error: e.message }, e.status);
    console.error(`[${donde}]`, e instanceof Error ? e.message : e);
    return responder({ error: 'No se pudo completar. Reintenta en un momento.' }, 500);
  }
}
