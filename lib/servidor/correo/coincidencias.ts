/**
 * Cruza los correos leídos con los contactos de la persona. Sin IA y sin
 * guardar nada: solo coincidencia exacta de dirección y una regla de estado.
 */

import type { MensajeLeido } from './microsoft';

export type ContactoCorreo = {
  id: string;
  nombre: string;
  empresa: string | null;
  email: string;
};

export type Situacion = 'te_toca_responder' | 'esperas_respuesta' | 'al_dia';

export type Conversacion = {
  id: string;
  contacto: { id: string; nombre: string; empresa: string };
  asunto: string;
  fecha: string;
  extracto: string;
  enlace: string;
  situacion: Situacion;
};

const DIAS_DE_ESPERA = 3;
const LARGO_EXTRACTO = 160;

const normal = (d: string | null | undefined) => (d ?? '').trim().toLowerCase();

export function cruzarConversaciones(
  mensajes: MensajeLeido[],
  contactos: ContactoCorreo[],
  buzon: string,
  ahora = Date.now()
): Conversacion[] {
  const propio = normal(buzon);
  const porCorreo = new Map<string, ContactoCorreo>();
  for (const c of contactos) {
    const email = normal(c.email);
    if (email && email !== propio && !porCorreo.has(email)) porCorreo.set(email, c);
  }

  const hilos = new Map<string, MensajeLeido[]>();
  for (const m of mensajes) {
    const clave = m.conversationId || m.id;
    const hilo = hilos.get(clave);
    if (hilo) hilo.push(m);
    else hilos.set(clave, [m]);
  }

  const salida: Conversacion[] = [];
  for (const [id, hilo] of hilos) {
    hilo.sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha));
    const ultimo = hilo[0];
    const remitente = normal(ultimo.from?.emailAddress?.address);

    // El contacto del hilo: el del mensaje más reciente en que aparezca uno
    let contacto: ContactoCorreo | undefined;
    for (const m of hilo) {
      contacto = [m.from, ...(m.toRecipients ?? []), ...(m.ccRecipients ?? [])]
        .map((d) => porCorreo.get(normal(d?.emailAddress?.address)))
        .find(Boolean);
      if (contacto) break;
    }
    if (!contacto) continue;

    const mio = ultimo.enviado || remitente === propio;
    const situacion: Situacion =
      !mio && porCorreo.has(remitente)
        ? 'te_toca_responder'
        : mio && ahora - Date.parse(ultimo.fecha) >= DIAS_DE_ESPERA * 86400000
          ? 'esperas_respuesta'
          : 'al_dia';

    salida.push({
      id,
      contacto: { id: contacto.id, nombre: contacto.nombre, empresa: contacto.empresa ?? '' },
      asunto: ultimo.subject?.trim() || '(sin asunto)',
      fecha: ultimo.fecha,
      extracto: (ultimo.bodyPreview ?? '').replace(/\s+/g, ' ').trim().slice(0, LARGO_EXTRACTO),
      enlace: ultimo.webLink ?? '',
      situacion,
    });
  }

  const orden: Record<Situacion, number> = { te_toca_responder: 0, esperas_respuesta: 1, al_dia: 2 };
  return salida.sort((a, b) => orden[a.situacion] - orden[b.situacion] || Date.parse(b.fecha) - Date.parse(a.fecha));
}
