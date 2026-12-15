/**
 * Subgrupos dentro de un cliente, según el campo "Área" del contacto
 * (p. ej. BBVA: CIB, Banca Empresas, Riesgos).
 */

export const SIN_AREA = 'Sin área';

type ConArea = { area?: string | null };

export const areaDe = (c: ConArea) => c.area?.trim() || SIN_AREA;

/** Orden alfabético; los que no tienen área van al final. */
export function compararArea(a: ConArea, b: ConArea): number {
  const x = areaDe(a);
  const y = areaDe(b);
  if (x === y) return 0;
  if (x === SIN_AREA) return 1;
  if (y === SIN_AREA) return -1;
  return x.localeCompare(y, 'es', { sensitivity: 'base' });
}

/** Solo vale la pena subdividir si el cliente tiene más de un área distinta. */
export const tieneSubgrupos = (lista: ConArea[]) => new Set(lista.map(areaDe)).size > 1;
