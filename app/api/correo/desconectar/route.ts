/** Borra la conexión de la persona. Solo acepta peticiones desde la propia app. */

import { baseDatos } from '@/lib/servidor/identidad';
import { origenPermitido, personaConectada, responder } from '@/lib/servidor/correo/config';

export async function POST(req: Request) {
  const o = origenPermitido(req);
  if (!o || req.headers.get('origin') !== o.origen) return responder({ error: 'Petición no permitida.' }, 403);
  const persona = await personaConectada(req);
  if (!persona) return responder({ error: 'No pudimos confirmar tu identidad.' }, 401);

  try {
    await baseDatos().prepare('DELETE FROM conexiones_correo WHERE manager_id = ?').bind(persona.id).run();
    return responder({ conectado: false });
  } catch {
    console.error('[correo] no se pudo desconectar');
    return responder({ error: 'No pudimos desconectar tu correo.' }, 500);
  }
}
