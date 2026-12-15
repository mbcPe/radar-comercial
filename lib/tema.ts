/**
 * Tema sugerido: de qué hablar con cada contacto, según su historial y su empresa.
 * Son reglas sobre los datos del Radar (sin IA). Lo usan la agenda y el correo semanal.
 */

import { diasHastaCumple } from './cartera';

/** Última actividad registrada de un contacto. D1 devuelve pasos_hecho como 0/1. */
export type UltimaActividad = {
  fecha: string | null;
  resultado: string | null;
  proximos_pasos: string | null;
  pasos_hecho: boolean | number | null;
};

type ContactoTema = {
  empresa?: string | null;
  oportunidad?: string | null;
  cumple?: string | null;
};

const SECTORES: [RegExp, string][] = [
  [/bbva|bcp|interbank|scotiabank|banbif|mibanco|santander|pichincha|banco|caja|cofide|bcrp|sbs|ligo/i, 'banca'],
  [/visa|telered|yappy|plin|cce|nequi|amex|banred|mastercard/i, 'medios de pago'],
  [/alpayana|minsur|antamina|komatsu|dumas|stracon|ameco|nexa|poderosa|minera|mining|gym/i, 'minería'],
  [/seguro|insur/i, 'seguros'],
  [/toyota|belcorp|danper|amcor|pacasmayo|apuesta/i, 'su industria'],
];

const recortar = (t: string, n = 90) => (t.length > n ? t.slice(0, n).trimEnd() + '…' : t);

export function temaSugerido(c: ContactoTema, ultima?: UltimaActividad): string {
  if (ultima?.proximos_pasos && !ultima.pasos_hecho) {
    return `Retoma lo pendiente: «${recortar(ultima.proximos_pasos)}»`;
  }
  const cumple = diasHastaCumple(c.cumple);
  if (cumple !== null && cumple <= 7) {
    return cumple === 0 ? 'Hoy es su cumpleaños: salúdale' : `Su cumpleaños es en ${cumple} días: salúdale`;
  }
  if (c.oportunidad) return `Pregunta por el avance de «${recortar(c.oportunidad, 60)}»`;
  if (ultima?.resultado && !/^Contacto registrado desde/i.test(ultima.resultado)) {
    return `Sigue la última conversación: «${recortar(ultima.resultado)}»`;
  }
  const sector = SECTORES.find(([re]) => re.test(c.empresa || ''))?.[1];
  if (sector) return `Comparte un caso de IA aplicado a ${sector} y propón 30 minutos para conversar`;
  return `Comparte una novedad de IA útil para ${c.empresa || 'su empresa'} y pregunta por sus prioridades 2027`;
}
