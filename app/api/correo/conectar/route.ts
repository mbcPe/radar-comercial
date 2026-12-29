/** Manda a la persona a iniciar sesión en Microsoft (código de autorización + PKCE). */

import { aBase64Url, cifrar } from '@/lib/servidor/correo/cifrado';
import { BASE, configCorreo, origenPermitido, personaConectada, responder, urlRetorno } from '@/lib/servidor/correo/config';
import { AAD_FLUJO, cookieFlujo, redirigir, VIGENCIA_S, type Flujo } from '@/lib/servidor/correo/flujo';
import { PERMISOS, urlAutorizar } from '@/lib/servidor/correo/microsoft';

const azar = () => aBase64Url(crypto.getRandomValues(new Uint8Array(32)));

export async function GET(req: Request) {
  const o = origenPermitido(req);
  if (!o) return responder({ error: 'Dirección no permitida.' }, 400);
  const persona = await personaConectada(req);
  if (!persona) return responder({ error: 'No pudimos confirmar tu identidad.' }, 401);
  const config = configCorreo(o);
  if (!config) return redirigir(`${o.origen}${BASE}/?correo=sin_configurar`);

  const flujo: Flujo = {
    state: azar(),
    verificador: azar(),
    nonce: azar(),
    email: persona.email,
    vence: Date.now() + VIGENCIA_S * 1000,
  };
  const huella = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(flujo.verificador));

  const destino = new URL(urlAutorizar(config));
  destino.search = new URLSearchParams({
    client_id: config.clientId,
    response_type: 'code',
    response_mode: 'query',
    redirect_uri: urlRetorno(o),
    scope: PERMISOS,
    state: flujo.state,
    nonce: flujo.nonce,
    code_challenge: aBase64Url(new Uint8Array(huella)),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();

  const cookie = await cifrar(config.clave, JSON.stringify(flujo), AAD_FLUJO);
  return redirigir(destino.toString(), cookieFlujo(cookie, o));
}
