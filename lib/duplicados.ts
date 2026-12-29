/**
 * Detección de contactos repetidos. Solo propone: siempre decide una persona.
 */

export type ContactoComparable = {
  id: string;
  nombre: string;
  empresa: string | null;
  email?: string | null;
  telefono?: string | null;
};

export type Motivo = 'correo' | 'nombre' | 'telefono' | 'usuario' | 'parecido';

export const TEXTO_MOTIVO: Record<Motivo, string> = {
  correo: 'Mismo correo',
  nombre: 'Mismo nombre y empresa',
  telefono: 'Mismo teléfono y nombre parecido',
  usuario: 'El nombre de uno es el usuario del correo del otro',
  parecido: 'Nombre parecido en la misma empresa',
};

const palabras = (t: string | null | undefined) =>
  (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

const SOCIETARIAS = new Set(['sa', 'sac', 'saa', 'srl', 'eirl', 's', 'a', 'c']);
/** Clave de la empresa sin tildes, puntuación ni "S.A.C.". */
export function claveCliente(empresa: string | null | undefined): string {
  const p = palabras(empresa);
  while (p.length > 1 && SOCIETARIAS.has(p[p.length - 1])) p.pop();
  return p.join('');
}

const correo = (c: ContactoComparable) => (c.email ?? '').trim().toLowerCase();
const telefono = (c: ContactoComparable) => {
  const d = (c.telefono ?? '').replace(/\D/g, '');
  return d.length >= 7 ? d.slice(-9) : '';
};

/** Por qué dos contactos podrían ser la misma persona, o null. */
export function motivoDuplicado(a: ContactoComparable, b: ContactoComparable): Motivo | null {
  if (a.id === b.id) return null;
  if (correo(a) && correo(a) === correo(b)) return 'correo';

  const pa = [...new Set(palabras(a.nombre))];
  const pb = [...new Set(palabras(b.nombre))];
  const comunes = pa.filter((x) => x.length > 2 && pb.includes(x)).length;
  // Una central telefónica la comparten muchas personas: exige además un nombre en común
  if (telefono(a) && telefono(a) === telefono(b) && comunes > 0) return 'telefono';

  const empresa = claveCliente(a.empresa);
  if (!empresa || empresa !== claveCliente(b.empresa)) return null;
  if (pa.length > 0 && [...pa].sort().join(' ') === [...pb].sort().join(' ')) return 'nombre';

  const usuario = (c: ContactoComparable) => palabras(correo(c).split('@')[0]).join('');
  const junto = (p: string[]) => p.join('');
  if ((usuario(b).length > 3 && junto(palabras(a.nombre)) === usuario(b)) || (usuario(a).length > 3 && junto(palabras(b.nombre)) === usuario(a))) {
    return 'usuario';
  }
  const [corto, largo] = pa.length <= pb.length ? [pa, pb] : [pb, pa];
  if (corto.length >= 2 && corto.every((x) => largo.includes(x))) return 'parecido';
  return null;
}

/** Clave de un par sin importar el orden. */
export const clavePar = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`);

const FUERZA: Motivo[] = ['correo', 'nombre', 'telefono', 'usuario', 'parecido'];

/** Pares posibles, del más seguro al más dudoso. Compara solo dentro del mismo correo, teléfono o empresa. */
export function buscarDuplicados<T extends ContactoComparable>(lista: T[], descartados: Set<string> = new Set()) {
  const grupos = new Map<string, T[]>();
  for (const c of lista) {
    const e = claveCliente(c.empresa);
    for (const k of [correo(c) && `c:${correo(c)}`, telefono(c) && `t:${telefono(c)}`, e && `e:${e}`]) {
      if (k) grupos.set(k, [...(grupos.get(k) ?? []), c]);
    }
  }
  const pares = new Map<string, { a: T; b: T; motivo: Motivo }>();
  for (const g of grupos.values()) {
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length; j++) {
        const k = clavePar(g[i].id, g[j].id);
        if (pares.has(k) || descartados.has(k)) continue;
        const motivo = motivoDuplicado(g[i], g[j]);
        if (motivo) pares.set(k, { a: g[i], b: g[j], motivo });
      }
    }
  }
  return [...pares.values()].sort((x, y) => FUERZA.indexOf(x.motivo) - FUERZA.indexOf(y.motivo));
}
