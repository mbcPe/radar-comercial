import { claveCliente } from '@/lib/duplicados';
import type { Scope } from '@/lib/viewScope';
import type { Cliente, Persona } from './TarjetaCliente';

export type PropuestaAbierta = { contacto_id: string; manager_id: string };

/** El nombre escrito más veces para una misma empresa. */
function nombreFrecuente(personas: Persona[]): string {
  const cuenta = new Map<string, number>();
  for (const p of personas) {
    const n = p.empresa?.trim() ?? '';
    if (n) cuenta.set(n, (cuenta.get(n) ?? 0) + 1);
  }
  return [...cuenta].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Sin empresa';
}

/**
 * Una fila por empresa. `contactos` incluye archivados solo para ubicar la
 * empresa de una propuesta; no se muestran.
 */
export function agruparClientes(
  contactos: Persona[],
  abiertas: PropuestaAbierta[],
  scope: Scope,
  yo: string
): Cliente[] {
  const claveDe = new Map(contactos.map((c) => [c.id, claveCliente(c.empresa)]));
  const porClave = new Map<string, Persona[]>();
  for (const c of contactos) {
    if (c.archivado) continue;
    const k = claveDe.get(c.id)!;
    const grupo = porClave.get(k);
    if (grupo) grupo.push(c);
    else porClave.set(k, [c]);
  }

  const total = new Map<string, number>();
  const conPropuestaMia = new Set<string>();
  for (const p of abiertas) {
    const k = claveDe.get(p.contacto_id);
    if (k === undefined) continue;
    total.set(k, (total.get(k) ?? 0) + 1);
    if (p.manager_id === yo) conPropuestaMia.add(k);
  }

  const lista: Cliente[] = [];
  for (const [clave, todas] of porClave) {
    const visibles = scope === 'propia' ? todas.filter((p) => p.manager_id === yo) : todas;
    if (visibles.length === 0 && !conPropuestaMia.has(clave)) continue;
    todas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    lista.push({
      clave,
      nombre: clave === '' ? 'Sin empresa' : nombreFrecuente(todas),
      todas,
      visibles: visibles.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
      // "Sin empresa" no es un cliente: no se le pide decisor
      abiertas: clave === '' ? 0 : (total.get(clave) ?? 0),
      faltaDecisor: clave !== '' && !todas.some((p) => p.rol_compra === 'decisor'),
    });
  }

  const urgente = (c: Cliente) => (c.abiertas > 0 && c.faltaDecisor ? 0 : 1);
  return lista.sort(
    (a, b) =>
      Number(a.clave === '') - Number(b.clave === '') ||
      urgente(a) - urgente(b) ||
      a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
  );
}
