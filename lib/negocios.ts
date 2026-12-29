/**
 * Reglas de propuestas y contratos, compartidas por las pantallas y el servidor:
 * etapas, motivos, documentos y cuándo algo pide atención.
 */

import { diasHasta } from './cartera';

export const ETAPAS = [
  { value: 'preparacion', label: 'En preparación' },
  { value: 'enviada', label: 'Enviada' },
  { value: 'negociacion', label: 'En negociación' },
  { value: 'ganada', label: 'Ganada' },
  { value: 'perdida', label: 'Perdida' },
] as const;
export type Etapa = (typeof ETAPAS)[number]['value'];

export const MOTIVOS = {
  ganada: [
    { value: 'relacion', label: 'Relación con el cliente' },
    { value: 'experiencia', label: 'Experiencia o equipo' },
    { value: 'alcance', label: 'Alcance propuesto' },
    { value: 'precio', label: 'Precio' },
    { value: 'otro', label: 'Otro' },
  ],
  perdida: [
    { value: 'precio', label: 'Precio' },
    { value: 'competencia', label: 'Eligió a otra empresa' },
    { value: 'sin_presupuesto', label: 'Sin presupuesto' },
    { value: 'postergada', label: 'El cliente la postergó' },
    { value: 'sin_respuesta', label: 'Nunca respondió' },
    { value: 'alcance', label: 'El alcance no encajó' },
    { value: 'otro', label: 'Otro' },
  ],
} as const;

export const MONEDAS = [
  { value: 'USD', label: 'US$' },
  { value: 'PEN', label: 'S/' },
] as const;
export type Moneda = (typeof MONEDAS)[number]['value'];

export const TIPOS_CONTRATO = [
  { value: 'contrato', label: 'Contrato' },
  { value: 'extension', label: 'Extensión' },
  { value: 'adenda', label: 'Adenda' },
  { value: 'otro', label: 'Otro' },
] as const;

export const ESTADOS_CONTRATO = [
  { value: 'vigente', label: 'Vigente' },
  { value: 'renovado', label: 'Renovado' },
  { value: 'terminado', label: 'Terminado' },
] as const;

export const ESTADOS_DOC = [
  { value: 'no_aplica', label: 'No aplica' },
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'listo', label: 'Listo' },
] as const;
export type EstadoDoc = (typeof ESTADOS_DOC)[number]['value'];

export const DOCUMENTOS = [
  { campo: 'doc_adenda', label: 'Adenda' },
  { campo: 'doc_oc', label: 'Orden de compra' },
  { campo: 'doc_firma', label: 'Firma' },
] as const;

export const ROLES_COMPRA = [
  { value: 'decisor', label: 'Decide' },
  { value: 'influenciador', label: 'Influye' },
  { value: 'usuario', label: 'Usa el servicio' },
  { value: 'compras', label: 'Compras o legal' },
] as const;
export type RolCompra = (typeof ROLES_COMPRA)[number]['value'];

export type Propuesta = {
  id: string;
  nombre: string;
  contacto_id: string;
  manager_id: string;
  etapa: Etapa;
  monto: number | null;
  moneda: Moneda;
  fecha_envio: string | null;
  ultima_respuesta: string | null;
  proximo_paso: string | null;
  proxima_fecha: string | null;
  motivo: string | null;
  motivo_detalle: string | null;
  fecha_cierre: string | null;
  notas: string | null;
  proyecto_id: string | null;
  created_at: string;
  editado_en: string | null;
  /** true: el monto, las notas y el detalle del motivo llegan vacíos porque es de otra persona. */
  restringido: boolean;
};

export type Contrato = {
  id: string;
  nombre: string;
  contacto_id: string;
  manager_id: string;
  propuesta_id: string | null;
  tipo: string;
  estado: 'vigente' | 'renovado' | 'terminado';
  fecha_inicio: string | null;
  fecha_fin: string;
  aviso_dias: number;
  doc_adenda: EstadoDoc;
  doc_oc: EstadoDoc;
  doc_firma: EstadoDoc;
  proximo_paso: string | null;
  monto: number | null;
  moneda: Moneda;
  notas: string | null;
  created_at: string;
  editado_en: string | null;
  restringido: boolean;
};

/** Sin noticias del cliente por más de estos días, una propuesta enviada pide insistir. */
export const DIAS_SIN_RESPUESTA = 14;

export const estaAbierta = (p: Pick<Propuesta, 'etapa'>) => p.etapa !== 'ganada' && p.etapa !== 'perdida';

export const etiqueta = (lista: readonly { value: string; label: string }[], valor: string | null | undefined) =>
  lista.find((x) => x.value === valor)?.label ?? '';

export type Alerta = { nivel: 'alto' | 'medio'; texto: string; dias: number };

const enDias = (n: number) => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
const haceDias = (n: number) => (n === 1 ? 'ayer' : `hace ${n} días`);

/** Documentos que faltan, con su nombre. */
export const docsPendientes = (c: Pick<Contrato, 'doc_adenda' | 'doc_oc' | 'doc_firma'>) =>
  DOCUMENTOS.filter((d) => c[d.campo] === 'pendiente').map((d) => d.label);

/** Qué atender de un contrato, o null. `dias` ordena: menor es más urgente. */
export function alertaContrato(c: Contrato): Alerta | null {
  if (c.estado !== 'vigente') return null;
  const fin = diasHasta(c.fecha_fin);
  if (fin === null) return { nivel: 'alto', texto: 'La fecha de fin no es válida', dias: -999 };
  if (fin < 0) return { nivel: 'alto', texto: `Venció ${haceDias(-fin)}`, dias: fin };

  const faltan = docsPendientes(c);
  const inicio = diasHasta(c.fecha_inicio);
  const sinRespaldo = faltan.length > 0 && inicio !== null && inicio <= 0;
  if (fin <= c.aviso_dias) {
    return { nivel: fin <= 7 || sinRespaldo ? 'alto' : 'medio', texto: `Vence ${enDias(fin)}`, dias: fin };
  }
  if (sinRespaldo) return { nivel: 'alto', texto: `Ya empezó y falta: ${faltan.join(', ')}`, dias: 7 };
  return null;
}

/** Qué atender de una propuesta abierta, o null. */
export function alertaPropuesta(p: Propuesta): Alerta | null {
  if (!estaAbierta(p)) return null;
  const paso = diasHasta(p.proxima_fecha);
  if (paso === null) return { nivel: 'alto', texto: 'Sin próximo paso con fecha', dias: -1 };
  if (paso < 0) return { nivel: 'alto', texto: `Próximo paso vencido ${haceDias(-paso)}`, dias: paso };
  if (paso === 0) return { nivel: 'medio', texto: 'Próximo paso hoy', dias: 0 };
  // Con un paso ya agendado para esta semana no hace falta insistir en el silencio
  if (paso > 7 && p.etapa !== 'preparacion') {
    const silencio = diasHasta(p.ultima_respuesta ?? p.fecha_envio);
    if (silencio !== null && -silencio > DIAS_SIN_RESPUESTA) {
      return { nivel: 'medio', texto: `Sin respuesta ${haceDias(-silencio)}`, dias: paso };
    }
  }
  return null;
}

export function formatearImporte(monto: number | null, moneda: string): string {
  if (monto === null) return '—';
  return `${etiqueta(MONEDAS, moneda) || moneda} ${monto.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

/** Suma por moneda: soles y dólares nunca se mezclan en un solo total. */
export function totalesPorMoneda(filas: { monto: number | null; moneda: string }[]): { moneda: string; total: number }[] {
  return MONEDAS.map((m) => ({
    moneda: m.value,
    total: filas.filter((f) => f.moneda === m.value).reduce((s, f) => s + (f.monto ?? 0), 0),
  })).filter((t) => t.total > 0);
}
