/**
 * Propuestas y contratos.
 *   GET  → { yo, admin, propuestas, contratos }
 *   POST { tipo: 'propuesta' | 'contrato', id?, datos, mostrar_monto? } → { fila }
 *
 * Todo el equipo ve qué hay en curso; el monto, las notas y el detalle del motivo
 * solo los ven la persona responsable y los administradores. Editar, igual.
 */

import { leerFecha } from '@/lib/cartera';
import {
  DOCUMENTOS, ESTADOS_CONTRATO, ESTADOS_DOC, ETAPAS, MONEDAS, MOTIVOS, TIPOS_CONTRATO,
} from '@/lib/negocios';
import { atender, cuerpoDe, Rechazo, usuarioDe, type Usuario } from '@/lib/servidor/acceso';
import { baseDatos } from '@/lib/servidor/identidad';

type Fila = Record<string, string | number | null>;
type Datos = Record<string, unknown>;

const RESERVADO = ['monto', 'notas', 'motivo_detalle'];

function visible(f: Fila, u: Usuario) {
  const restringido = !u.admin && f.manager_id !== u.id;
  if (!restringido) return { ...f, restringido };
  const copia: Record<string, unknown> = { ...f, restringido };
  for (const c of RESERVADO) if (c in copia) copia[c] = null;
  return copia;
}

function texto(v: unknown, campo: string, max: number, obligatorio = false): string | null {
  if (v !== null && v !== undefined && typeof v !== 'string') throw new Rechazo(`${campo}: valor no válido.`);
  const t = (v ?? '').trim();
  if (!t && obligatorio) throw new Rechazo(`Falta: ${campo}.`);
  if (t.length > max) throw new Rechazo(`${campo}: máximo ${max} caracteres.`);
  return t || null;
}
function fecha(v: unknown, campo: string, obligatoria = false): string | null {
  const t = texto(v, campo, 10, obligatoria);
  if (t && (!/^\d{4}-\d{2}-\d{2}$/.test(t) || !leerFecha(t))) throw new Rechazo(`${campo}: la fecha no es válida.`);
  return t;
}
function opcion(v: unknown, campo: string, lista: readonly { value: string }[]): string {
  if (!lista.some((x) => x.value === v)) throw new Rechazo(`${campo}: elige una opción de la lista.`);
  return v as string;
}
function importe(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1e9) throw new Rechazo('El monto no es válido.');
  return Math.round(v * 100) / 100;
}

/** Hoy en Lima (UTC-5 todo el año): el servidor corre en UTC. */
const hoyEnLima = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);

function validarPropuesta(d: Datos): Fila {
  const etapa = opcion(d.etapa, 'Etapa', ETAPAS);
  const cerrada = etapa === 'ganada' || etapa === 'perdida';
  const enviada = etapa === 'enviada' || etapa === 'negociacion';
  return {
    nombre: texto(d.nombre, 'Nombre de la propuesta', 160, true),
    etapa,
    monto: importe(d.monto),
    moneda: opcion(d.moneda, 'Moneda', MONEDAS),
    fecha_envio: fecha(d.fecha_envio, 'Fecha de envío', enviada),
    ultima_respuesta: fecha(d.ultima_respuesta, 'Última respuesta'),
    // Toda propuesta abierta queda con qué hacer y cuándo
    proximo_paso: texto(d.proximo_paso, 'Próximo paso', 300, !cerrada),
    proxima_fecha: fecha(d.proxima_fecha, 'Fecha del próximo paso', !cerrada),
    motivo: cerrada ? opcion(d.motivo, 'Motivo', MOTIVOS[etapa as 'ganada' | 'perdida']) : null,
    motivo_detalle: cerrada ? texto(d.motivo_detalle, 'Detalle del motivo', 500) : null,
    fecha_cierre: cerrada ? (fecha(d.fecha_cierre, 'Fecha de cierre') ?? hoyEnLima()) : null,
    notas: texto(d.notas, 'Notas', 2000),
  };
}

function validarContrato(d: Datos): Fila {
  const inicio = fecha(d.fecha_inicio, 'Fecha de inicio');
  const fin = fecha(d.fecha_fin, 'Fecha de fin', true)!;
  if (inicio && inicio > fin) throw new Rechazo('La fecha de inicio es posterior a la de fin.');
  const aviso = d.aviso_dias;
  if (typeof aviso !== 'number' || !Number.isInteger(aviso) || aviso < 1 || aviso > 180) {
    throw new Rechazo('El aviso debe estar entre 1 y 180 días.');
  }
  const docs = Object.fromEntries(DOCUMENTOS.map((x) => [x.campo, opcion(d[x.campo], x.label, ESTADOS_DOC)]));
  return {
    nombre: texto(d.nombre, 'Nombre del contrato', 160, true),
    tipo: opcion(d.tipo, 'Tipo', TIPOS_CONTRATO),
    estado: opcion(d.estado, 'Estado', ESTADOS_CONTRATO),
    fecha_inicio: inicio,
    fecha_fin: fin,
    aviso_dias: aviso,
    ...docs,
    proximo_paso: texto(d.proximo_paso, 'Próximo paso', 300),
    monto: importe(d.monto),
    moneda: opcion(d.moneda, 'Moneda', MONEDAS),
    notas: texto(d.notas, 'Notas', 2000),
  };
}

export async function GET(req: Request) {
  return atender('negocios', async () => {
    const u = await usuarioDe(req);
    const db = baseDatos();
    const [p, c] = await db.batch<Fila>([
      db.prepare('SELECT * FROM propuestas ORDER BY created_at DESC'),
      db.prepare('SELECT * FROM contratos ORDER BY fecha_fin ASC'),
    ]);
    return {
      yo: u.id,
      admin: u.admin,
      propuestas: (p.results ?? []).map((f) => visible(f, u)),
      contratos: (c.results ?? []).map((f) => visible(f, u)),
    };
  });
}

export async function POST(req: Request) {
  return atender('negocios', async () => {
    const cuerpo = await cuerpoDe(req);
    const u = await usuarioDe(req);
    const db = baseDatos();
    if (cuerpo.tipo !== 'propuesta' && cuerpo.tipo !== 'contrato') throw new Rechazo('Tipo no válido.');
    const esPropuesta = cuerpo.tipo === 'propuesta';
    const tabla = esPropuesta ? 'propuestas' : 'contratos';
    const d = cuerpo.datos;
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Rechazo('Faltan los datos.');
    const datos = d as Datos;
    const fila = esPropuesta ? validarPropuesta(datos) : validarContrato(datos);

    let anterior: Fila | null = null;
    if (cuerpo.id !== undefined && cuerpo.id !== null) {
      if (typeof cuerpo.id !== 'string') throw new Rechazo('Registro no válido.');
      anterior = await db.prepare(`SELECT * FROM ${tabla} WHERE id = ?`).bind(cuerpo.id).first<Fila>();
      if (!anterior) throw new Rechazo('No se encontró el registro.', 404);
      if (!u.admin && anterior.manager_id !== u.id) {
        throw new Rechazo('Solo la persona responsable o un administrador puede editarlo.', 403);
      }
      if (esPropuesta && anterior.proyecto_id && fila.etapa !== 'ganada') {
        throw new Rechazo('Esta propuesta ya se registró como proyecto ganado y no se puede reabrir.');
      }
    }

    // Contacto: obligatorio al crear; al editar se conserva si no viene otro
    const contactoId = texto(datos.contacto_id, 'Contacto', 80) ?? anterior?.contacto_id;
    if (!contactoId) throw new Rechazo('Falta: Contacto.');
    if (contactoId !== anterior?.contacto_id) {
      const ok = await db.prepare('SELECT 1 FROM contactos WHERE id = ? AND archivado = 0').bind(contactoId).first();
      if (!ok) throw new Rechazo('El contacto no existe o está archivado.');
    }
    fila.contacto_id = contactoId;

    const responsable = texto(datos.manager_id, 'Responsable', 80) ?? anterior?.manager_id ?? u.id;
    if (responsable !== (anterior?.manager_id ?? u.id)) {
      if (!u.admin) throw new Rechazo('Solo un administrador puede cambiar el responsable.', 403);
      const ok = await db.prepare('SELECT 1 FROM managers WHERE id = ? AND activo = 1').bind(responsable).first();
      if (!ok) throw new Rechazo('La persona responsable no existe o está inactiva.');
    }
    fila.manager_id = responsable;

    if (!esPropuesta) {
      const origen = texto(datos.propuesta_id, 'Propuesta', 80) ?? (anterior?.propuesta_id as string | null) ?? null;
      if (origen && origen !== anterior?.propuesta_id) {
        const p = await db.prepare('SELECT manager_id FROM propuestas WHERE id = ?').bind(origen).first<Fila>();
        if (!p || (!u.admin && p.manager_id !== u.id)) throw new Rechazo('La propuesta de origen no es válida.');
      }
      fila.propuesta_id = origen;
    }

    const id = anterior ? (anterior.id as string) : crypto.randomUUID();
    const sentencias: D1PreparedStatement[] = [];

    // Al ganarla se suma a "Proyectos ganados". Ahí los montos son en US$ y los ve todo el equipo.
    if (esPropuesta && fila.etapa === 'ganada' && !anterior?.proyecto_id) {
      // Id derivado de la propuesta: dos envíos seguidos no crean dos proyectos
      fila.proyecto_id = `pr-${id}`;
      const monto = cuerpo.mostrar_monto === true && fila.moneda === 'USD' ? fila.monto : null;
      sentencias.push(
        db
          .prepare('INSERT OR IGNORE INTO proyectos (id, nombre, contacto_id, monto, fecha_cierre, manager_id) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(fila.proyecto_id, fila.nombre, fila.contacto_id, monto, fila.fecha_cierre, fila.manager_id)
      );
    }

    if (anterior) {
      fila.editado_en = new Date().toISOString();
      const cols = Object.keys(fila);
      sentencias.push(
        db.prepare(`UPDATE ${tabla} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ? RETURNING *`)
          .bind(...cols.map((c) => fila[c]), id)
      );
    } else {
      const nueva: Fila = { id, ...fila };
      const cols = Object.keys(nueva);
      sentencias.push(
        db.prepare(`INSERT INTO ${tabla} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING *`)
          .bind(...cols.map((c) => nueva[c]))
      );
    }
    const r = await db.batch<Fila>(sentencias);
    return { fila: visible(r[r.length - 1].results[0], u) };
  });
}
