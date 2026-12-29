/** ¿Se puede conectar el correo y ya está conectado el de esta persona? */

import { baseDatos } from '@/lib/servidor/identidad';
import { configCorreo, origenPermitido, personaConectada, responder } from '@/lib/servidor/correo/config';

export async function GET(req: Request) {
  const persona = await personaConectada(req);
  if (!persona) return responder({ error: 'No pudimos confirmar tu identidad.' }, 401);

  // Sin configurar no se toca la tabla: la app funciona aunque falte la migración
  if (!configCorreo(origenPermitido(req))) {
    return responder({ configurado: false, conectado: false, buzon: null });
  }

  try {
    const fila = await baseDatos()
      .prepare('SELECT buzon FROM conexiones_correo WHERE manager_id = ?')
      .bind(persona.id)
      .first<{ buzon: string }>();
    return responder({ configurado: true, conectado: Boolean(fila), buzon: fila?.buzon ?? null });
  } catch {
    console.error('[correo] no se pudo leer la conexión');
    return responder({ error: 'No pudimos revisar tu conexión de correo.' }, 500);
  }
}
