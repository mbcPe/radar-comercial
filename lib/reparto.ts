/**
 * Reparto de contactos por semanas: convierte una lista sin fecha en una
 * agenda cumplible (máximo N contactos por semana calendario, solo días
 * hábiles). Función pura: no toca la base ni la hora del sistema; recibe "hoy".
 *
 * Las fechas son días del calendario local en formato AAAA-MM-DD (ver
 * lib/cartera.ts): se construyen con new Date(a, m, d) y nunca con
 * toISOString(), que corre un día según la zona horaria.
 */

import { aISO, leerFecha } from '@/lib/cartera';

export type ParaRepartir = {
  id: string;
  prioridad: string | null;
  empresa: string | null;
  nombre: string;
};

export type Asignacion = { id: string; fecha: string };

const RANGO_PRIORIDAD: Record<string, number> = { P1: 0, P2: 1, P3: 2 };
const rango = (p: string | null) => RANGO_PRIORIDAD[p ?? ''] ?? 3;

const esHabil = (d: Date) => d.getDay() >= 1 && d.getDay() <= 5;
const masUnDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

/** P1, P2, P3 y sin prioridad; dentro de cada una, por empresa y nombre. */
function ordenar(lista: ParaRepartir[]): ParaRepartir[] {
  const cmp = (a: string | null, b: string | null) =>
    (a || '').localeCompare(b || '', 'es', { sensitivity: 'base' });
  return [...lista].sort(
    (a, b) =>
      rango(a.prioridad) - rango(b.prioridad) ||
      cmp(a.empresa, b.empresa) ||
      cmp(a.nombre, b.nombre) ||
      cmp(a.id, b.id)
  );
}

/**
 * Asigna fechas desde el próximo día hábil a partir de mañana. Cada semana
 * calendario (lunes a domingo) recibe como máximo `porSemana` contactos,
 * repartidos parejo entre sus días hábiles. Si la primera semana ya empezó,
 * recibe solo la parte proporcional a los días que le quedan.
 */
export function repartirPorSemanas(lista: ParaRepartir[], porSemana: number, hoy: string): Asignacion[] {
  const tope = Math.floor(porSemana);
  if (!Number.isFinite(tope) || tope < 1) throw new Error('Los contactos por semana deben ser al menos 1.');
  const base = leerFecha(hoy);
  if (!base) throw new Error(`Fecha de hoy no válida: ${hoy}`);

  const pendientes = ordenar(lista);
  const salida: Asignacion[] = [];

  let dia = masUnDia(base);
  while (!esHabil(dia)) dia = masUnDia(dia);

  let i = 0;
  while (i < pendientes.length) {
    // Días hábiles de esta semana desde `dia` hasta el viernes
    const dias: Date[] = [];
    let d = dia;
    while (esHabil(d)) {
      dias.push(d);
      d = masUnDia(d);
    }
    // `d` es sábado: la siguiente semana empieza el lunes
    while (!esHabil(d)) d = masUnDia(d);
    dia = d;

    const k = Math.min(Math.ceil((tope * dias.length) / 5), pendientes.length - i);
    const q = Math.floor(k / dias.length);
    const resto = k % dias.length;
    dias.forEach((fecha, j) => {
      const cuantos = q + (j < resto ? 1 : 0);
      for (let n = 0; n < cuantos; n++) salida.push({ id: pendientes[i++].id, fecha: aISO(fecha) });
    });
  }
  return salida;
}

/** Semanas calendario usadas y última fecha, para el resumen previo. */
export function resumenReparto(asignaciones: Asignacion[]): { semanas: number; ultima: string | null } {
  const lunes = new Set<string>();
  let ultima: string | null = null;
  for (const a of asignaciones) {
    const f = leerFecha(a.fecha);
    if (!f) continue;
    lunes.add(aISO(new Date(f.getFullYear(), f.getMonth(), f.getDate() - ((f.getDay() + 6) % 7))));
    if (!ultima || a.fecha > ultima) ultima = a.fecha;
  }
  return { semanas: lunes.size, ultima };
}
