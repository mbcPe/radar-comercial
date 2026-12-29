/**
 * Regreso desde Microsoft. A la pantalla solo vuelve un código corto:
 * nada de tokens ni mensajes de Microsoft en la dirección ni en los logs.
 */

import { baseDatos } from '@/lib/servidor/identidad';
import { cifrar, descifrar } from '@/lib/servidor/correo/cifrado';
import { BASE, configCorreo, origenPermitido, personaConectada, responder, urlRetorno } from '@/lib/servidor/correo/config';
import { AAD_FLUJO, cookieFlujo, leerCookie, redirigir, type Flujo } from '@/lib/servidor/correo/flujo';
import { ErrorMicrosoft, miPerfil, pedirTokens, validarIdToken } from '@/lib/servidor/correo/microsoft';

export async function GET(req: Request) {
  const o = origenPermitido(req);
  if (!o) return responder({ error: 'Dirección no permitida.' }, 400);
  const volver = (codigo: string) => redirigir(`${o.origen}${BASE}/?correo=${codigo}`, cookieFlujo('', o));

  const persona = await personaConectada(req);
  if (!persona) return volver('sesion');
  const config = configCorreo(o);
  if (!config) return volver('sin_configurar');

  let flujo: Flujo;
  try {
    flujo = JSON.parse(await descifrar(config.clave, leerCookie(req) ?? '', AAD_FLUJO)) as Flujo;
  } catch {
    return volver('vencido');
  }
  if (!(flujo.vence > Date.now())) return volver('vencido');

  const q = new URL(req.url).searchParams;
  if (q.get('state') !== flujo.state) return volver('estado');
  if (flujo.email !== persona.email) return volver('usuario');
  if (q.get('error')) return volver(q.get('error') === 'access_denied' ? 'cancelado' : 'microsoft');
  const codigo = q.get('code');
  if (!codigo) return volver('microsoft');

  try {
    const tokens = await pedirTokens(config, {
      grant_type: 'authorization_code',
      code: codigo,
      redirect_uri: urlRetorno(o),
      code_verifier: flujo.verificador,
    });
    const quien = validarIdToken(config, tokens.id_token, flujo.nonce);
    if (!quien) return volver('identidad');
    if (!tokens.refresh_token || !/(^|[\s/])Mail\.Read(\s|$)/i.test(tokens.scope ?? '')) return volver('permiso');

    const perfil = await miPerfil(config, tokens.access_token);
    const buzon = (perfil.mail || perfil.userPrincipalName || quien.usuario).toLowerCase();
    if (!buzon) return volver('identidad');

    await baseDatos()
      .prepare(
        `INSERT INTO conexiones_correo (manager_id, buzon, microsoft_id, refresh_cifrado, alcance)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (manager_id) DO UPDATE SET
           buzon = excluded.buzon, microsoft_id = excluded.microsoft_id,
           refresh_cifrado = excluded.refresh_cifrado, alcance = excluded.alcance,
           actualizado = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
      )
      .bind(persona.id, buzon, quien.oid, await cifrar(config.clave, tokens.refresh_token, persona.id), tokens.scope ?? '')
      .run();
    return volver('conectado');
  } catch (e) {
    console.error('[correo] no se pudo conectar:', e instanceof ErrorMicrosoft ? e.message : 'interno');
    return volver(e instanceof ErrorMicrosoft ? 'microsoft' : 'interno');
  }
}
