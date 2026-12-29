/**
 * Acceso desde la pantalla a /api/duplicados. Nunca lanza: devuelve { datos, error }.
 * En modo demo responde con datos ficticios y no guarda nada.
 */

import { MODO_D1, MODO_DEMO } from '@/lib/modoDemo';
import { USUARIO_DEMO } from '@/lib/demoData';

/** Rol de compra y duplicados existen solo en la versión Cloudflare y en la demo. */
export const CON_CRM = MODO_D1 || MODO_DEMO;

export type Fusion = {
  id: string;
  principal_id: string;
  duplicado_id: string;
  hecho_en: string;
  principal: string;
  duplicado: string;
  empresa: string | null;
  puede_deshacer: boolean;
};

export type EstadoDuplicados = { yo: string; admin: boolean; descartados: string[]; fusiones: Fusion[] };

export type Accion =
  | { accion: 'unificar'; principal_id: string; duplicado_id: string }
  | { accion: 'deshacer'; fusion_id: string }
  | { accion: 'descartar'; a_id: string; b_id: string };

export type Respuesta<T> = { datos: T; error: null } | { datos: null; error: string };

const URL_API = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api/duplicados`;

async function pedir<T>(opciones: RequestInit): Promise<Respuesta<T>> {
  try {
    const r = await fetch(URL_API, opciones);
    const j = (await r.json().catch(() => null)) as { error?: string } | null;
    if (!r.ok || !j || j.error) {
      return { datos: null, error: j?.error ?? 'No se pudo completar. Reintenta en un momento.' };
    }
    return { datos: j as unknown as T, error: null };
  } catch {
    return { datos: null, error: 'Sin conexión con el servidor. Revisa tu internet y reintenta.' };
  }
}

export async function leerDuplicados(): Promise<Respuesta<EstadoDuplicados>> {
  if (MODO_DEMO) {
    return { datos: { yo: USUARIO_DEMO.id, admin: true, descartados: [], fusiones: [] }, error: null };
  }
  return pedir<EstadoDuplicados>({ cache: 'no-store' });
}

export async function enviarDuplicado(cuerpo: Accion): Promise<Respuesta<{ fusion_id?: string }>> {
  if (MODO_DEMO) return { datos: { fusion_id: 'demo' }, error: null };
  return pedir<{ fusion_id?: string }>({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
}
