'use client';

/** Tarjetas de una propuesta y de un contrato. */

import Link from 'next/link';
import { Card, Chip } from '@/components/ui/kit';
import { formatearFecha } from '@/lib/cartera';
import {
  alertaContrato, alertaPropuesta, docsPendientes, estaAbierta, etiqueta,
  ESTADOS_CONTRATO, ETAPAS, MOTIVOS, TIPOS_CONTRATO, type Contrato, type Propuesta,
} from '@/lib/negocios';
import { ChipAlerta, Importe, type ContactoMin } from './comun';

type Comunes = {
  /** Sin contacto no se muestra la línea (en la ficha sobra). */
  contacto?: ContactoMin;
  responsable?: string;
  puedeEditar: boolean;
  onEditar: () => void;
};

function Marco({
  nombre, contacto, responsable, puedeEditar, onEditar, importe, children,
}: Comunes & { nombre: string; importe: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="flex min-w-0 flex-col gap-2 border border-ceramica-300 p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h3 className="min-w-0 break-words text-sm font-semibold text-mbc">{nombre}</h3>
        {importe}
      </div>
      {contacto && (
        <Link href={`/contactos/${contacto.id}`} className="flex min-h-11 items-center break-words text-sm text-acento-600 underline">
          {contacto.nombre} · {contacto.empresa}
        </Link>
      )}
      {children}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-arena">{responsable ? `Responsable: ${responsable}` : ''}</span>
        {puedeEditar && (
          <button type="button" onClick={onEditar} aria-label={`Editar ${nombre}`} className="btn-ghost min-h-11 px-4 text-sm">
            Editar
          </button>
        )}
      </div>
    </Card>
  );
}

export function TarjetaPropuesta({ propuesta: p, ...resto }: Comunes & { propuesta: Propuesta }) {
  const alerta = alertaPropuesta(p);
  return (
    <Marco {...resto} nombre={p.nombre} importe={<Importe monto={p.monto} moneda={p.moneda} restringido={p.restringido} />}>
      <div className="flex flex-wrap gap-2">
        <Chip color={p.etapa === 'ganada' ? 'verde' : 'mbc'}>{etiqueta(ETAPAS, p.etapa)}</Chip>
        {alerta && <ChipAlerta alerta={alerta} />}
      </div>
      {estaAbierta(p) ? (
        <p className="break-words text-sm text-tinta">
          <span className="font-medium">Próximo paso:</span> {p.proximo_paso ?? 'sin definir'} · {formatearFecha(p.proxima_fecha)}
        </p>
      ) : (
        <p className="break-words text-sm text-tinta">
          Cerrada el {formatearFecha(p.fecha_cierre)} · {etiqueta(MOTIVOS[p.etapa as 'ganada' | 'perdida'], p.motivo) || 'sin motivo'}
        </p>
      )}
    </Marco>
  );
}

export function TarjetaContrato({ contrato: c, ...resto }: Comunes & { contrato: Contrato }) {
  const alerta = alertaContrato(c);
  const faltan = docsPendientes(c);
  return (
    <Marco {...resto} nombre={c.nombre} importe={<Importe monto={c.monto} moneda={c.moneda} restringido={c.restringido} />}>
      <div className="flex flex-wrap gap-2">
        <Chip color={c.estado === 'vigente' ? 'mbc' : 'neutral'}>
          {etiqueta(TIPOS_CONTRATO, c.tipo)} · {etiqueta(ESTADOS_CONTRATO, c.estado)}
        </Chip>
        {alerta && <ChipAlerta alerta={alerta} />}
      </div>
      <p className="text-sm text-tinta">
        <span className="font-medium">Vence:</span> {formatearFecha(c.fecha_fin)}
      </p>
      <p className="break-words text-sm text-tinta">
        <span className="font-medium">Documentos pendientes:</span> {faltan.length ? faltan.join(', ') : 'ninguno'}
      </p>
      {c.proximo_paso && (
        <p className="break-words text-sm text-tinta">
          <span className="font-medium">Próximo paso:</span> {c.proximo_paso}
        </p>
      )}
    </Marco>
  );
}
