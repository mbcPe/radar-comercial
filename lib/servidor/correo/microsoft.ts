/**
 * Llamadas a Microsoft (login y Graph). Solo lectura.
 *
 * Los errores llevan un código corto: nunca se registra ni se devuelve el
 * mensaje de Microsoft, que puede traer datos de la cuenta.
 */

import type { Config } from './config';

export const PERMISOS = 'openid profile offline_access User.Read Mail.Read';

const CAMPOS = 'id,conversationId,subject,from,toRecipients,ccRecipients,receivedDateTime,sentDateTime,bodyPreview,webLink';
const POR_PAGINA = 100;
const MAX_PAGINAS = 5; // por carpeta
const PLAZO_MS = 20000;

export class ErrorMicrosoft extends Error {}

export type Tokens = { access_token: string; refresh_token?: string; id_token?: string; scope?: string };

export const urlAutorizar = (c: Config) => `${c.login}/${c.tenant}/oauth2/v2.0/authorize`;

export async function pedirTokens(c: Config, datos: Record<string, string>): Promise<Tokens> {
  let r: Response;
  let j: Partial<Tokens> & { error?: string };
  try {
    r = await fetch(`${c.login}/${c.tenant}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: c.clientId, client_secret: c.secreto, scope: PERMISOS, ...datos }).toString(),
      redirect: 'manual',
      signal: AbortSignal.timeout(PLAZO_MS),
    });
    j = await r.json();
  } catch {
    throw new ErrorMicrosoft('sin_respuesta');
  }
  if (!r.ok || !j.access_token) {
    throw new ErrorMicrosoft(j.error === 'invalid_grant' ? 'invalid_grant' : 'rechazado');
  }
  return j as Tokens;
}

/**
 * Datos del id_token. No se verifica la firma porque llega directo del servidor
 * de Microsoft por HTTPS, a cambio del código y el secreto (OpenID Connect
 * Core 3.1.3.7); sí se validan tenant, aplicación, nonce y vigencia.
 */
export function validarIdToken(c: Config, idToken: string | undefined, nonce: string) {
  try {
    const parte = (idToken ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(parte), (x) => x.charCodeAt(0));
    const d = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    if (String(d.tid).toLowerCase() !== c.tenant) return null;
    if (d.aud !== c.clientId || d.nonce !== nonce) return null;
    if (typeof d.exp !== 'number' || d.exp * 1000 <= Date.now()) return null;
    if (typeof d.oid !== 'string' || !d.oid) return null;
    return { oid: d.oid, usuario: typeof d.preferred_username === 'string' ? d.preferred_username : '' };
  } catch {
    return null;
  }
}

async function graph<T>(url: string, token: string, plazo: AbortSignal): Promise<T> {
  let r: Response;
  try {
    // redirect manual: el token nunca sigue a otra dirección
    r = await fetch(url, { headers: { authorization: `Bearer ${token}` }, redirect: 'manual', signal: plazo });
  } catch {
    throw new ErrorMicrosoft('sin_respuesta');
  }
  if (!r.ok) throw new ErrorMicrosoft(`graph_${r.status}`);
  return (await r.json()) as T;
}

export function miPerfil(c: Config, token: string) {
  return graph<{ mail?: string | null; userPrincipalName?: string }>(
    `${c.graph}/v1.0/me?$select=mail,userPrincipalName`,
    token,
    AbortSignal.timeout(PLAZO_MS)
  );
}

type Direccion = { emailAddress?: { address?: string | null } };

export type Mensaje = {
  id: string;
  conversationId?: string;
  subject?: string | null;
  from?: Direccion | null;
  toRecipients?: Direccion[];
  ccRecipients?: Direccion[];
  receivedDateTime?: string;
  sentDateTime?: string;
  bodyPreview?: string | null;
  webLink?: string | null;
};

export type MensajeLeido = Mensaje & { enviado: boolean; fecha: string };

async function leerCarpeta(c: Config, token: string, enviados: boolean, desde: string, plazo: AbortSignal) {
  const campoFecha = enviados ? 'sentDateTime' : 'receivedDateTime';
  const consulta = new URLSearchParams({
    $select: CAMPOS,
    $filter: `${campoFecha} ge ${desde}`,
    $orderby: `${campoFecha} desc`,
    $top: String(POR_PAGINA),
  });
  const origenGraph = new URL(c.graph).origin;
  let url: string | null = `${c.graph}/v1.0/me/mailFolders/${enviados ? 'sentitems' : 'inbox'}/messages?${consulta}`;
  const mensajes: MensajeLeido[] = [];

  for (let pagina = 0; url && pagina < MAX_PAGINAS; pagina++) {
    let j: { value?: Mensaje[]; '@odata.nextLink'?: string };
    try {
      j = await graph(url, token, plazo);
    } catch (e) {
      // Se acabó el plazo con páginas ya leídas: se entrega lo que hay y se avisa
      if (pagina > 0 && plazo.aborted) break;
      throw e;
    }
    for (const m of j.value ?? []) mensajes.push({ ...m, enviado: enviados, fecha: m[campoFecha] ?? '' });
    const siguiente = j['@odata.nextLink'];
    if (!siguiente) url = null;
    // Un enlace a otro host no se sigue: queda como lectura incompleta
    else if (URL.canParse(siguiente) && new URL(siguiente).origin === origenGraph) url = siguiente;
    else break;
  }

  return { mensajes, truncado: url !== null };
}

/** Bandeja de entrada y Enviados desde `desde`. */
export async function leerBuzon(c: Config, token: string, desde: string) {
  const plazo = AbortSignal.timeout(PLAZO_MS);
  const carpetas = await Promise.all([
    leerCarpeta(c, token, false, desde, plazo),
    leerCarpeta(c, token, true, desde, plazo),
  ]);

  // Si una carpeta quedó a medias, de ambas se usa solo el tramo completo: si no,
  // un hilo ya respondido podría aparecer como "esperas respuesta"
  const corte = carpetas
    .filter((x) => x.truncado)
    // el más antiguo que sí se llegó a leer de esa carpeta
    .map((x) => x.mensajes.map((m) => m.fecha).sort()[0] ?? '')
    .sort()
    .at(-1);

  return {
    mensajes: carpetas.flatMap((x) => x.mensajes).filter((m) => !corte || m.fecha >= corte),
    truncado: carpetas.some((x) => x.truncado),
  };
}
