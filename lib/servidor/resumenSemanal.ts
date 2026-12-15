/**
 * Correo de los lunes: a cada manager, los contactos que le toca tocar en la
 * semana y sus próximos pasos pendientes.
 *
 * Lo dispara el Cron Trigger del Worker (ver worker.mjs y wrangler.jsonc).
 * Envía con Cloudflare Email Sending (binding EMAIL). Sin EMAIL o sin
 * RESUMEN_DESDE no envía nada: solo deja en el log qué habría mandado.
 * Con RESUMEN_SOLO_A todos los correos van a esa dirección (piloto).
 */

import { diasHasta, diasHastaCumple, formatearFecha } from '../cartera';
import { temaSugerido, type UltimaActividad } from '../tema';
import { LOGOS, claveEmpresa } from './logos';

/** Más de esto no se lee en un correo: el resto se ve en el Radar. */
const MAX_CONTACTOS = 15;
const ORDEN_PRIORIDAD: Record<string, number> = { P1: 0, P2: 1, P3: 2 };

export type EnvResumen = {
  DB: D1Database;
  EMAIL?: {
    send(m: {
      from: { email: string; name: string };
      to: string[];
      subject: string;
      html: string;
      text: string;
      attachments?: { disposition: 'inline'; contentId: string; filename: string; type: string; content: Uint8Array }[];
    }): Promise<unknown>;
  };
  /** Dirección remitente de un dominio verificado en Cloudflare Email Sending. */
  RESUMEN_DESDE?: string;
  /** Si viene, todos los correos se desvían a esta dirección. */
  RESUMEN_SOLO_A?: string;
  APP_URL?: string;
};

type ManagerFila = { id: string; nombre: string; email: string };
type ContactoFila = {
  id: string;
  nombre: string;
  empresa: string | null;
  cargo: string | null;
  prioridad: string | null;
  next_touch: string | null;
  oportunidad: string | null;
  cumple: string | null;
  manager_id: string;
};
type PasoFila = {
  id: string;
  contacto_id: string;
  autor_id: string;
  fecha: string | null;
  proximos_pasos: string;
};

export type DatosResumen = {
  managers: ManagerFila[];
  contactos: ContactoFila[];
  pasos: PasoFila[];
  /** Actividades de más reciente a más antigua: la primera de cada contacto es la última. */
  ultimas?: (UltimaActividad & { contacto_id: string })[];
};

export type Resumen = {
  para: string;
  nombre: string;
  asunto: string;
  html: string;
  texto: string;
  /** Claves de LOGOS usadas en el html como cid:logo-<clave>. */
  logos: string[];
  conteo: { semana: number; pasos: number; cumples: number };
};

/** Lee de D1 solo lo que el correo necesita. */
export async function cargarDatos(db: D1Database): Promise<DatosResumen> {
  const [m, c, p, u] = await db.batch([
    db.prepare("SELECT id, nombre, email FROM managers WHERE activo = 1 AND email IS NOT NULL AND email != ''"),
    db.prepare(
      `SELECT id, nombre, empresa, cargo, prioridad, next_touch, oportunidad, cumple, manager_id
         FROM contactos
        WHERE archivado = 0 AND COALESCE(estado, 'activo') != 'pausa'`
    ),
    db.prepare(
      `SELECT a.id, a.contacto_id, a.autor_id, a.fecha, a.proximos_pasos
         FROM actividades a JOIN contactos c ON c.id = a.contacto_id
        WHERE a.pasos_hecho = 0 AND TRIM(COALESCE(a.proximos_pasos, '')) != '' AND c.archivado = 0
        ORDER BY a.fecha ASC`
    ),
    db.prepare(
      'SELECT contacto_id, fecha, resultado, proximos_pasos, pasos_hecho FROM actividades ORDER BY fecha DESC, created_at DESC'
    ),
  ]);
  return {
    managers: (m.results ?? []) as ManagerFila[],
    contactos: (c.results ?? []) as ContactoFila[],
    pasos: (p.results ?? []) as PasoFila[],
    ultimas: (u.results ?? []) as DatosResumen['ultimas'],
  };
}

const esc = (t: string | null | undefined) =>
  String(t ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

/** Logo de la empresa o, si no hay, su nombre. El alt cubre a quien bloquea imágenes. */
function empresaHtml(empresa: string | null, usados: Set<string>): string {
  const clave = claveEmpresa(empresa);
  const logo = Object.hasOwn(LOGOS, clave) ? LOGOS[clave] : undefined;
  if (!logo) return esc(empresa);
  usados.add(clave);
  return `<img src="cid:logo-${clave}" width="${logo.w}" height="${logo.h}" alt="${logo.conNombre ? '' : esc(empresa)}" title="${esc(empresa)}" style="width:${logo.w}px;height:${logo.h}px;border:0;vertical-align:middle">${logo.conNombre ? ` ${esc(empresa)}` : ''}`;
}

const AZUL = '#0A3A6B';
const ROJO = '#A62222';
const GRIS = '#7C8899';
const AMBAR = '#E58413';
const ACENTO = '#1F6FEB';

/** Resumen visual: cifras grandes y una barra con el estado de los contactos. Solo tablas, por Outlook. */
function resumenHtml(semana: { dias: number | null }[], pasos: number, cumples: number): string {
  const vencidos = semana.filter((x) => x.dias !== null && x.dias < 0).length;
  const sinFecha = semana.filter((x) => x.dias === null).length;
  const cifras: [number, string, string][] = [
    [semana.length, semana.length === 1 ? 'persona por contactar' : 'personas por contactar', AZUL],
    [pasos, pasos === 1 ? 'próximo paso pendiente' : 'próximos pasos pendientes', ACENTO],
  ];
  if (cumples) cifras.push([cumples, 'cumpleaños en 7 días', AMBAR]);
  const estados = (
    [
      [vencidos, vencidos === 1 ? 'vencido' : 'vencidos', ROJO],
      [sinFecha, 'sin fecha', AMBAR],
      [semana.length - vencidos - sinFecha, 'a tiempo', ACENTO],
    ] as [number, string, string][]
  ).filter(([n]) => n > 0);

  const tabla = (filas: string, margen: string) =>
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-top:${margen}">${filas}</table>`;
  return (
    tabla(
      `<tr>${cifras
        .map(
          ([n, texto, color]) =>
            `<td width="${Math.floor(100 / cifras.length)}%" valign="top" style="padding-right:12px"><div style="font-size:44px;line-height:48px;font-weight:700;color:${color}">${n}</div><div style="font-size:13px;color:#2B3440">${texto}</div></td>`
        )
        .join('')}</tr>`,
      '16px'
    ) +
    (estados.length
      ? tabla(
          `<tr>${estados
            .map(
              ([n, , color]) =>
                `<td width="${Math.max(2, Math.round((n / semana.length) * 100))}%" height="14" bgcolor="${color}" style="background:${color};height:14px;line-height:14px;font-size:1px">&nbsp;</td>`
            )
            .join('')}</tr>`,
          '18px'
        ) +
        `<p style="margin:8px 0 0;font-size:13px;color:#2B3440">${estados
          .map(([n, texto, color]) => `<span style="color:${color}">&#9632;</span>&nbsp;<b>${n}</b>&nbsp;${texto.replace(' ', '&nbsp;')}`)
          .join(' &nbsp;&nbsp; ')}</p>`
      : '')
  );
}

function plazo(dias: number | null): { texto: string; color: string } {
  if (dias === null) return { texto: 'sin fecha válida · ponle una', color: ROJO };
  if (dias < 0) return { texto: `vencido hace ${-dias} d`, color: ROJO };
  if (dias === 0) return { texto: 'hoy', color: AZUL };
  return { texto: `en ${dias} d`, color: GRIS };
}

/** Arma un correo por manager. Sin pendientes, no hay correo. */
export function armarResumenes(datos: DatosResumen, appUrl: string, hoy = new Date()): Resumen[] {
  const url = appUrl.replace(/\/$/, '');
  const hastaDomingo = 7 - (hoy.getDay() === 0 ? 7 : hoy.getDay());
  const porId = new Map(datos.contactos.map((c) => [c.id, c]));
  const fechaTitulo = hoy.toLocaleDateString('es', { day: 'numeric', month: 'long' });
  const resumenes: Resumen[] = [];
  const ultimaDe = new Map<string, UltimaActividad>();
  for (const u of datos.ultimas ?? []) if (!ultimaDe.has(u.contacto_id)) ultimaDe.set(u.contacto_id, u);

  for (const m of datos.managers) {
    const propios = datos.contactos.filter((c) => c.manager_id === m.id);

    const semana = propios
      .map((c) => ({ c, dias: diasHasta(c.next_touch) }))
      .filter(({ dias }) => dias === null || dias <= hastaDomingo)
      // Primero la prioridad; dentro de ella lo más vencido, y al final lo que no tiene fecha
      .sort(
        (a, b) =>
          (ORDEN_PRIORIDAD[a.c.prioridad ?? ''] ?? 3) - (ORDEN_PRIORIDAD[b.c.prioridad ?? ''] ?? 3) ||
          (a.dias ?? 9999) - (b.dias ?? 9999)
      );
    const visibles = semana.slice(0, MAX_CONTACTOS);
    const resto = semana.length - visibles.length;

    const pasos = datos.pasos
      .filter((p) => p.autor_id === m.id || porId.get(p.contacto_id)?.manager_id === m.id)
      .filter((p) => porId.has(p.contacto_id));

    const cumples = propios
      .map((c) => ({ c, dias: diasHastaCumple(c.cumple) }))
      .filter((x): x is { c: ContactoFila; dias: number } => x.dias !== null && x.dias <= 7)
      .sort((a, b) => a.dias - b.dias);

    if (semana.length === 0 && pasos.length === 0 && cumples.length === 0) continue;

    const usados = new Set<string>();
    const asunto =
      `Tu semana en el Radar: ${semana.length} ${semana.length === 1 ? 'contacto' : 'contactos'}` +
      (pasos.length ? ` y ${pasos.length} ${pasos.length === 1 ? 'paso pendiente' : 'pasos pendientes'}` : '');

    const filaContacto = ({ c, dias }: { c: ContactoFila; dias: number | null }) => {
      const p = plazo(dias);
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #E6EDF6">
          <a href="${url}/contactos/${esc(c.id)}" style="color:${AZUL};font-weight:600;text-decoration:none">${esc(c.nombre)}</a>
          <div style="color:#2B3440;font-size:13px;margin:4px 0">${empresaHtml(c.empresa, usados)}${c.cargo ? ` · ${esc(c.cargo)}` : ''}</div>
          ${c.oportunidad ? `<div style="color:#2B3440;font-size:13px"><b>En juego:</b> ${esc(c.oportunidad)}</div>` : ''}
          <div style="color:#2B3440;font-size:13px;margin-top:2px"><b style="color:${AZUL}">Tema sugerido:</b> ${esc(temaSugerido(c, ultimaDe.get(c.id)))}</div>
        </td>
        <td style="padding:10px 0 10px 12px;border-bottom:1px solid #E6EDF6;text-align:right;white-space:nowrap;font-size:13px">
          <span style="color:${p.color};font-weight:600">${p.texto}</span><br>
          <span style="color:${GRIS}">${esc(c.prioridad ?? '')}</span>
        </td>
      </tr>`;
    };

    const filaPaso = (p: PasoFila) => {
      const c = porId.get(p.contacto_id)!;
      return `<tr><td style="padding:10px 0;border-bottom:1px solid #E6EDF6;font-size:14px;color:#2B3440">
        ${esc(p.proximos_pasos)}
        <div style="font-size:13px;color:${GRIS}">
          <a href="${url}/contactos/${esc(c.id)}" style="color:${AZUL};text-decoration:none">${esc(c.nombre)}</a>
          · ${empresaHtml(c.empresa, usados)} · registrado el ${esc(formatearFecha(p.fecha))}
        </div></td></tr>`;
    };

    const seccion = (titulo: string, cuerpo: string) =>
      `<h2 style="font-size:15px;color:${AZUL};margin:28px 0 4px">${titulo}</h2>
       <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">${cuerpo}</table>`;

    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(asunto)}</title></head><body style="margin:0;background:#EDF1F6;font-family:Segoe UI,Arial,sans-serif">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff">
        <tr><td style="background:${AZUL};padding:18px 24px;color:#fff;font-size:13px;letter-spacing:.04em">RADAR COMERCIAL · MBC</td></tr>
        <tr><td style="padding:24px">
          <p style="margin:0;color:${GRIS};font-size:13px">Semana del ${esc(fechaTitulo)}</p>
          <h1 style="margin:6px 0 0;font-size:22px;color:${AZUL};font-weight:600">Hola, ${esc(m.nombre.split(' ')[0])}</h1>
          ${resumenHtml(semana, pasos.length, cumples.length)}
          ${semana.length ? seccion(resto > 0 ? `Los ${visibles.length} contactos para empezar` : 'A quién contactar', visibles.map(filaContacto).join('')) : ''}
          ${resto > 0 ? `<p style="margin:10px 0 0;font-size:13px;color:${GRIS}">Y ${resto} más en <a href="${url}/" style="color:${AZUL}">tu semana</a>. Descarta ahí a quienes no quieras contactar.</p>` : ''}
          ${pasos.length ? seccion('Próximos pasos pendientes', pasos.map(filaPaso).join('')) : ''}
          ${cumples.length ? seccion('Cumpleaños de los próximos 7 días', cumples.map(({ c, dias }) => `<tr><td style="padding:8px 0;border-bottom:1px solid #E6EDF6;font-size:14px;color:#2B3440"><a href="${url}/contactos/${esc(c.id)}" style="color:${AZUL};text-decoration:none;font-weight:600">${esc(c.nombre)}</a> · ${empresaHtml(c.empresa, usados)} — ${dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `en ${dias} días`}</td></tr>`).join('')) : ''}
          <p style="margin:28px 0 0">
            <a href="${url}/" style="display:inline-block;background:${AZUL};color:#fff;text-decoration:none;padding:10px 18px;font-size:14px;font-weight:600">Abrir mi semana en el Radar</a>
          </p>
        </td></tr>
        <tr><td style="padding:14px 24px;color:${GRIS};font-size:12px;border-top:1px solid #E6EDF6">
          Recibes este correo cada lunes porque tienes cartera asignada en el Radar Comercial.
          Marca los pasos como hechos en <a href="${url}/actividades" style="color:${GRIS}">Actividades</a> para que no vuelvan a aparecer.
        </td></tr>
      </table></td></tr></table></body></html>`;

    const texto = [
      `Radar Comercial · semana del ${fechaTitulo}`,
      '',
      ...(semana.length
        ? [
            'A QUIÉN CONTACTAR',
            ...visibles.map(
              ({ c, dias }) =>
                `- ${c.nombre} (${c.empresa ?? ''}) — ${plazo(dias).texto}. Tema: ${temaSugerido(c, ultimaDe.get(c.id))}`
            ),
            ...(resto > 0 ? [`Y ${resto} más en el Radar.`] : []),
            '',
          ]
        : []),
      ...(pasos.length
        ? ['PRÓXIMOS PASOS PENDIENTES', ...pasos.map((p) => `- ${p.proximos_pasos} — ${porId.get(p.contacto_id)!.nombre}`), '']
        : []),
      ...(cumples.length ? ['CUMPLEAÑOS', ...cumples.map(({ c, dias }) => `- ${c.nombre}: en ${dias} días`), ''] : []),
      `Abrir el Radar: ${url}/`,
    ].join('\n');

    resumenes.push({
      para: m.email,
      nombre: m.nombre,
      asunto,
      html,
      texto,
      logos: [...usados],
      conteo: { semana: semana.length, pasos: pasos.length, cumples: cumples.length },
    });
  }
  return resumenes;
}

/** Punto de entrada del Cron Trigger. */
export async function enviarResumenSemanal(env: EnvResumen): Promise<void> {
  const resumenes = armarResumenes(await cargarDatos(env.DB), env.APP_URL || 'https://comercial.mbc-latam.com');

  if (!env.EMAIL || !env.RESUMEN_DESDE) {
    console.log(
      `[resumen-semanal] sin EMAIL/RESUMEN_DESDE: no se envía. Se habrían enviado ${resumenes.length}:`,
      resumenes.map((r) => `${r.para} (${r.conteo.semana} contactos, ${r.conteo.pasos} pasos)`).join('; ')
    );
    return;
  }

  for (const r of resumenes) {
    const destino = env.RESUMEN_SOLO_A || r.para;
    // Un fallo con un manager no corta el envío a los demás
    try {
      await env.EMAIL.send({
        from: { email: env.RESUMEN_DESDE, name: 'MBC · Radar Comercial' },
        to: [destino],
        subject: env.RESUMEN_SOLO_A ? `[piloto · ${r.para}] ${r.asunto}` : r.asunto,
        html: r.html,
        text: r.texto,
        attachments: r.logos.map((k) => ({
          disposition: 'inline' as const,
          contentId: `logo-${k}`,
          filename: `${k}.png`,
          type: 'image/png',
          // En bytes: como texto base64 la imagen llega ilegible a Outlook
          content: Uint8Array.from(atob(LOGOS[k].png), (ch) => ch.charCodeAt(0)),
        })),
      });
      console.log(`[resumen-semanal] enviado a ${destino}`);
    } catch (e) {
      console.error(`[resumen-semanal] falló ${destino}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
