/**
 * Unificar contactos repetidos sin borrar nada.
 *   GET  → { descartados: string[], fusiones: [...] }
 *   POST { accion: 'unificar', principal_id, duplicado_id }
 *        { accion: 'deshacer', fusion_id }
 *        { accion: 'descartar', a_id, b_id }
 *
 * Unificar pasa el historial al contacto que se conserva, completa sus datos vacíos
 * y archiva el otro. "detalle" guarda lo que había, y con eso se puede deshacer.
 */

import { clavePar } from '@/lib/duplicados';
import { atender, cuerpoDe, Rechazo, usuarioDe, type Usuario } from '@/lib/servidor/acceso';
import { baseDatos } from '@/lib/servidor/identidad';

type Valor = string | number | null;
type Contacto = Record<string, Valor> & { id: string };
type Detalle = {
  antes: Record<string, Valor>;
  despues: Record<string, Valor>;
  movidos: Record<string, string[]>;
};

/** Tablas que apuntan a un contacto. Nombres fijos: van dentro del SQL. */
const HISTORIAL = ['actividades', 'proyectos', 'propuestas', 'contratos'] as const;
/** Datos que se completan solo si el contacto que se conserva no los tiene. */
const COMPLETAR = ['empresa', 'area', 'cargo', 'email', 'telefono', 'cumple', 'pais', 'oportunidad', 'rol_compra'];

const vacio = (v: Valor | undefined) => v === null || v === undefined || String(v).trim() === '';
const id = (v: unknown) => {
  if (typeof v !== 'string' || !v || v.length > 80) throw new Rechazo('Contacto no válido.');
  return v;
};

function exigirPermiso(u: Usuario, a: Contacto, b: Contacto) {
  if (u.admin || (a.manager_id === u.id && b.manager_id === u.id)) return;
  throw new Rechazo('Uno de los contactos es de otra persona. Pide a un administrador que lo haga.', 403);
}

async function leer(x: string, y: string): Promise<[Contacto, Contacto]> {
  const r = await baseDatos().prepare('SELECT * FROM contactos WHERE id IN (?, ?)').bind(x, y).all<Contacto>();
  const a = r.results.find((c) => c.id === x);
  const b = r.results.find((c) => c.id === y);
  if (!a || !b || x === y) throw new Rechazo('No se encontraron los dos contactos.', 404);
  return [a, b];
}

/** Lo que cambia en el contacto que se conserva. */
function combinar(p: Contacto, d: Contacto): Record<string, Valor> {
  const cambios: Record<string, Valor> = {};
  for (const c of COMPLETAR) if (vacio(p[c]) && !vacio(d[c])) cambios[c] = d[c];
  if (!vacio(d.notas) && d.notas !== p.notas) cambios.notas = vacio(p.notas) ? d.notas : `${p.notas}\n\n${d.notas}`;
  // Último contacto: el más reciente. Próximo: el más cercano, para no perder un compromiso.
  if (!vacio(d.last_touch) && (vacio(p.last_touch) || String(d.last_touch) > String(p.last_touch))) cambios.last_touch = d.last_touch;
  if (!vacio(d.next_touch) && (vacio(p.next_touch) || String(d.next_touch) < String(p.next_touch))) cambios.next_touch = d.next_touch;
  return cambios;
}

async function unificar(u: Usuario, principalId: string, duplicadoId: string) {
  const db = baseDatos();
  const [p, d] = await leer(principalId, duplicadoId);
  exigirPermiso(u, p, d);
  if (p.archivado || d.archivado) throw new Rechazo('Uno de los contactos está archivado. Actualiza la página.', 409);
  const previa = await db.prepare('SELECT 1 FROM fusiones WHERE duplicado_id = ? AND revertido_en IS NULL').bind(d.id).first();
  if (previa) throw new Rechazo('Este contacto ya se unificó antes. Deshaz primero esa unificación.', 409);

  const despues = combinar(p, d);
  const antes = Object.fromEntries(Object.keys(despues).map((c) => [c, p[c] ?? null]));
  const filas = await db.batch<{ id: string }>(
    HISTORIAL.map((t) => db.prepare(`SELECT id FROM ${t} WHERE contacto_id = ?`).bind(d.id))
  );
  const movidos = Object.fromEntries(HISTORIAL.map((t, i) => [t, filas[i].results.map((f) => f.id)]));
  const detalle: Detalle = { antes, despues, movidos };
  const fusionId = crypto.randomUUID();
  const cols = Object.keys(despues);

  // batch es una transacción: o se guarda todo o nada. El índice único frena un doble envío.
  await db.batch([
    db.prepare('INSERT INTO fusiones (id, principal_id, duplicado_id, hecho_por, detalle) VALUES (?, ?, ?, ?, ?)')
      .bind(fusionId, p.id, d.id, u.id, JSON.stringify(detalle)),
    ...HISTORIAL.map((t) =>
      db.prepare(`UPDATE ${t} SET contacto_id = ? WHERE contacto_id = ? AND id IN (SELECT value FROM json_each(?))`)
        .bind(p.id, d.id, JSON.stringify(movidos[t]))
    ),
    ...(cols.length
      ? [db.prepare(`UPDATE contactos SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(...cols.map((c) => despues[c]), p.id)]
      : []),
    db.prepare('UPDATE contactos SET archivado = 1, archivado_en = ? WHERE id = ?').bind(new Date().toISOString(), d.id),
  ]);
  return { fusion_id: fusionId, movidos: Object.values(movidos).reduce((s, x) => s + x.length, 0) };
}

async function deshacer(u: Usuario, fusionId: string) {
  const db = baseDatos();
  const f = await db.prepare('SELECT * FROM fusiones WHERE id = ? AND revertido_en IS NULL').bind(fusionId)
    .first<{ principal_id: string; duplicado_id: string; detalle: string }>();
  if (!f) throw new Rechazo('Esa unificación no existe o ya se deshizo.', 404);
  const [p, d] = await leer(f.principal_id, f.duplicado_id);
  exigirPermiso(u, p, d);
  const otra = await db.prepare('SELECT 1 FROM fusiones WHERE duplicado_id = ? AND revertido_en IS NULL').bind(p.id).first();
  if (otra) throw new Rechazo('Este contacto se unificó después con otro. Deshaz primero esa unificación.', 409);

  const { antes, despues, movidos } = JSON.parse(f.detalle) as Detalle;
  // Lo que alguien cambió después de unificar se respeta
  const cols = Object.keys(antes).filter((c) => [...COMPLETAR, 'notas', 'last_touch', 'next_touch'].includes(c) && p[c] === despues[c]);
  await db.batch([
    ...HISTORIAL.map((t) =>
      db.prepare(`UPDATE ${t} SET contacto_id = ? WHERE contacto_id = ? AND id IN (SELECT value FROM json_each(?))`)
        .bind(d.id, p.id, JSON.stringify(movidos[t] ?? []))
    ),
    ...(cols.length
      ? [db.prepare(`UPDATE contactos SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).bind(...cols.map((c) => antes[c]), p.id)]
      : []),
    db.prepare('UPDATE contactos SET archivado = 0, archivado_en = NULL WHERE id = ?').bind(d.id),
    db.prepare('UPDATE fusiones SET revertido_en = ?, revertido_por = ? WHERE id = ?').bind(new Date().toISOString(), u.id, fusionId),
  ]);
  return { ok: true };
}

export async function GET(req: Request) {
  return atender('duplicados', async () => {
    const u = await usuarioDe(req);
    const db = baseDatos();
    const descartados = await db.prepare('SELECT a_id, b_id FROM duplicados_descartados').all<{ a_id: string; b_id: string }>();
    const fusiones = await db
      .prepare(
        `SELECT f.id, f.principal_id, f.duplicado_id, f.hecho_en, p.nombre AS principal, d.nombre AS duplicado, p.empresa,
                (? = 1 OR (p.manager_id = ? AND d.manager_id = ?)) AS puede_deshacer
           FROM fusiones f JOIN contactos p ON p.id = f.principal_id JOIN contactos d ON d.id = f.duplicado_id
          WHERE f.revertido_en IS NULL ORDER BY f.hecho_en DESC LIMIT 50`
      )
      .bind(u.admin ? 1 : 0, u.id, u.id)
      .all<Record<string, Valor>>();
    return {
      yo: u.id,
      admin: u.admin,
      descartados: descartados.results.map((x) => clavePar(x.a_id, x.b_id)),
      fusiones: fusiones.results.map((f) => ({ ...f, puede_deshacer: Boolean(f.puede_deshacer) })),
    };
  });
}

export async function POST(req: Request) {
  return atender('duplicados', async () => {
    const c = await cuerpoDe(req);
    const u = await usuarioDe(req);
    if (c.accion === 'unificar') return unificar(u, id(c.principal_id), id(c.duplicado_id));
    if (c.accion === 'deshacer') return deshacer(u, id(c.fusion_id));
    if (c.accion === 'descartar') {
      const [a, b] = await leer(id(c.a_id), id(c.b_id));
      exigirPermiso(u, a, b);
      const [x, y] = clavePar(a.id, b.id).split('|');
      await baseDatos().prepare('INSERT OR IGNORE INTO duplicados_descartados (a_id, b_id, hecho_por) VALUES (?, ?, ?)').bind(x, y, u.id).run();
      return { ok: true };
    }
    throw new Rechazo('Acción no válida.');
  });
}
