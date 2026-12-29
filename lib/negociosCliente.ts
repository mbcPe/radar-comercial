/**
 * Lectura y escritura de propuestas y contratos desde las pantallas.
 * Nunca lanza: devuelve { datos, error }. En modo demo usa datos ficticios y no guarda.
 */

import { hoyISO, sumarDias } from './cartera';
import { MODO_DEMO } from './modoDemo';
import type { Contrato, Propuesta, RolCompra } from './negocios';

export type DatosNegocios = {
  yo: string;
  admin: boolean;
  propuestas: Propuesta[];
  contratos: Contrato[];
};

export type Pedido = {
  tipo: 'propuesta' | 'contrato';
  id?: string;
  datos: Record<string, unknown>;
  mostrar_monto?: boolean;
};

type Resultado<T> = { datos: T | null; error: string | null };

const URL_API = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api/negocios`;

async function pedir<T>(init: RequestInit): Promise<Resultado<T>> {
  try {
    const r = await fetch(URL_API, init);
    const j = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!r.ok || !j || j.error) {
      return { datos: null, error: j?.error ?? 'No se pudo completar. Vuelve a entrar o reintenta en un momento.' };
    }
    return { datos: j, error: null };
  } catch {
    return { datos: null, error: 'Sin conexión con el servidor. Revisa tu internet y reintenta.' };
  }
}

export function leerNegocios(): Promise<Resultado<DatosNegocios>> {
  if (MODO_DEMO) return Promise.resolve({ datos: datosDemo(), error: null });
  return pedir<DatosNegocios>({ cache: 'no-store' });
}

export function guardarNegocio(pedido: Pedido): Promise<Resultado<{ fila: Propuesta | Contrato }>> {
  if (MODO_DEMO) {
    // Respuesta simulada para recorrer el flujo: nada se guarda
    const fila = { ...pedido.datos, id: pedido.id ?? 'demo-nuevo', restringido: false };
    return Promise.resolve({ datos: { fila: fila as unknown as Propuesta }, error: null });
  }
  return pedir<{ fila: Propuesta | Contrato }>({
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(pedido),
  });
}

/* ---------- Datos ficticios ---------- */

/** Roles de compra de algunos contactos de la demo. */
export const ROLES_DEMO: Record<string, RolCompra> = {
  c1: 'decisor',
  c2: 'decisor',
  c6: 'influenciador',
  c10: 'compras',
  c13: 'usuario',
};

// En la demo se entra como m1 sin permisos de administrador: así se ve cómo quedan los montos ajenos
const YO_DEMO = 'm1';

function datosDemo(): DatosNegocios {
  const propuesta = (p: Partial<Propuesta> & Pick<Propuesta, 'id' | 'nombre' | 'contacto_id' | 'manager_id' | 'etapa'>): Propuesta => {
    const restringido = p.manager_id !== YO_DEMO;
    const completa: Propuesta = {
      monto: null, moneda: 'USD', fecha_envio: null, ultima_respuesta: null, proximo_paso: null,
      proxima_fecha: null, motivo: null, motivo_detalle: null, fecha_cierre: null, notas: null,
      proyecto_id: null, created_at: hoyISO(), editado_en: null, restringido, ...p,
    };
    return restringido ? { ...completa, monto: null, notas: null, motivo_detalle: null } : completa;
  };
  const contrato = (c: Partial<Contrato> & Pick<Contrato, 'id' | 'nombre' | 'contacto_id' | 'manager_id' | 'fecha_fin'>): Contrato => {
    const restringido = c.manager_id !== YO_DEMO;
    const completo: Contrato = {
      propuesta_id: null, tipo: 'contrato', estado: 'vigente', fecha_inicio: null, aviso_dias: 30,
      doc_adenda: 'no_aplica', doc_oc: 'listo', doc_firma: 'listo', proximo_paso: null, monto: null,
      moneda: 'USD', notas: null, created_at: hoyISO(), editado_en: null, restringido, ...c,
    };
    return restringido ? { ...completo, monto: null, notas: null } : completo;
  };

  return {
    yo: YO_DEMO,
    admin: false,
    propuestas: [
      propuesta({ id: 'dp1', nombre: 'Calidad de datos fase 2', contacto_id: 'c1', manager_id: 'm1', etapa: 'negociacion', monto: 45000, fecha_envio: sumarDias(-20), ultima_respuesta: sumarDias(-6), proximo_paso: 'Revisar el alcance ajustado con la gerencia', proxima_fecha: sumarDias(-3) }),
      propuesta({ id: 'dp2', nombre: 'Tablero de indicadores financieros', contacto_id: 'c2', manager_id: 'm1', etapa: 'enviada', monto: 38000, moneda: 'PEN', fecha_envio: sumarDias(-25), proximo_paso: 'Reunión de cierre', proxima_fecha: sumarDias(12) }),
      propuesta({ id: 'dp3', nombre: 'Analítica de clientes', contacto_id: 'c6', manager_id: 'm1', etapa: 'preparacion', monto: 22000, proximo_paso: 'Enviar el primer borrador', proxima_fecha: sumarDias(4) }),
      propuesta({ id: 'dp4', nombre: 'Automatización de reportes', contacto_id: 'c3', manager_id: 'm2', etapa: 'enviada', monto: 61000, fecha_envio: sumarDias(-8), proximo_paso: 'Llamar para resolver dudas', proxima_fecha: hoyISO() }),
      propuesta({ id: 'dp5', nombre: 'Mapa de procesos', contacto_id: 'c7', manager_id: 'm3', etapa: 'perdida', monto: 18000, motivo: 'sin_presupuesto', fecha_cierre: sumarDias(-30) }),
    ],
    contratos: [
      contrato({ id: 'dk1', nombre: 'Soporte de datos maestros', contacto_id: 'c1', manager_id: 'm1', fecha_inicio: sumarDias(-340), fecha_fin: sumarDias(5), monto: 52000, proximo_paso: 'Proponer la renovación' }),
      contrato({ id: 'dk2', nombre: 'Célula de analítica', contacto_id: 'c6', manager_id: 'm1', tipo: 'extension', fecha_inicio: sumarDias(-10), fecha_fin: sumarDias(150), doc_oc: 'pendiente', monto: 40000, moneda: 'PEN' }),
      contrato({ id: 'dk3', nombre: 'Gobierno del dato', contacto_id: 'c4', manager_id: 'm2', fecha_inicio: sumarDias(-200), fecha_fin: sumarDias(26), monto: 90000 }),
      contrato({ id: 'dk4', nombre: 'Diagnóstico inicial', contacto_id: 'c9', manager_id: 'm3', estado: 'terminado', fecha_inicio: sumarDias(-120), fecha_fin: sumarDias(-40), monto: 15000 }),
    ],
  };
}
