/**
 * Conversaciones de los últimos 14 días con contactos propios. Se calcula en el
 * momento y no se guarda: ni el texto de los correos ni el access token.
 */

import { baseDatos } from '@/lib/servidor/identidad';
import { cifrar, descifrar } from '@/lib/servidor/correo/cifrado';
import { configCorreo, origenPermitido, personaConectada, responder } from '@/lib/servidor/correo/config';
import { cruzarConversaciones, type ContactoCorreo } from '@/lib/servidor/correo/coincidencias';
import { ErrorMicrosoft, leerBuzon, pedirTokens } from '@/lib/servidor/correo/microsoft';

const DIAS = 14;

const reconectar = () =>
  responder({ error: 'La conexión con Outlook venció. Vuelve a conectar tu correo.', reconectar: true }, 409);

export async function GET(req: Request) {
  const persona = await personaConectada(req);
  if (!persona) return responder({ error: 'No pudimos confirmar tu identidad.' }, 401);
  const config = configCorreo(origenPermitido(req));
  if (!config) return responder({ error: 'La conexión con Outlook no está configurada.' }, 409);

  try {
    const db = baseDatos();
    const conexion = await db
      .prepare('SELECT buzon, refresh_cifrado FROM conexiones_correo WHERE manager_id = ?')
      .bind(persona.id)
      .first<{ buzon: string; refresh_cifrado: string }>();
    if (!conexion) return reconectar();

    let refresh: string;
    try {
      refresh = await descifrar(config.clave, conexion.refresh_cifrado, persona.id);
    } catch {
      return reconectar();
    }

    let tokens;
    try {
      tokens = await pedirTokens(config, { grant_type: 'refresh_token', refresh_token: refresh });
    } catch (e) {
      if (!(e instanceof ErrorMicrosoft) || e.message !== 'invalid_grant') throw e;
      // Solo se borra el mismo token que Microsoft rechazó, no uno recién renovado
      await db
        .prepare('DELETE FROM conexiones_correo WHERE manager_id = ? AND refresh_cifrado = ?')
        .bind(persona.id, conexion.refresh_cifrado)
        .run();
      return reconectar();
    }

    if (tokens.refresh_token && tokens.refresh_token !== refresh) {
      await db
        .prepare(
          `UPDATE conexiones_correo SET refresh_cifrado = ?, actualizado = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
            WHERE manager_id = ? AND refresh_cifrado = ?`
        )
        .bind(await cifrar(config.clave, tokens.refresh_token, persona.id), persona.id, conexion.refresh_cifrado)
        .run();
    }

    const desde = new Date(Date.now() - DIAS * 86400000).toISOString();
    const { mensajes, truncado } = await leerBuzon(config, tokens.access_token, desde);
    const contactos = await db
      .prepare(
        `SELECT id, nombre, empresa, email FROM contactos
          WHERE manager_id = ? AND COALESCE(archivado, 0) = 0 AND email IS NOT NULL AND email != ''`
      )
      .bind(persona.id)
      .all<ContactoCorreo>();

    return responder({
      conversaciones: cruzarConversaciones(mensajes, contactos.results ?? [], conexion.buzon),
      truncado,
    });
  } catch (e) {
    console.error('[correo] no se pudo leer:', e instanceof ErrorMicrosoft ? e.message : 'interno');
    return responder({ error: 'No pudimos leer tu correo. Inténtalo de nuevo en unos minutos.' }, 502);
  }
}
