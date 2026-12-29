'use client';

/** En "Esta semana": mis propuestas y contratos que piden atención. Sin alertas no aparece. */

import Link from 'next/link';
import { Card } from '@/components/ui/kit';
import { MODO_D1, MODO_DEMO } from '@/lib/modoDemo';
import { alertaContrato, alertaPropuesta } from '@/lib/negocios';
import { ChipAlerta, compararAlertas, ErrorCarga, useNegocios } from './comun';

const MAXIMO = 5;

export default function TarjetaAlertas() {
  if (!MODO_D1 && !MODO_DEMO) return null;
  return <Contenido />;
}

function Contenido() {
  const { datos, contactos, cargando, error, recargar } = useNegocios();
  if (cargando) return null;
  // Si no se pudo revisar, se dice: callar parecería "no hay nada por vencer"
  if (!datos) return error ? <ErrorCarga mensaje={`No pudimos revisar tus alertas de negocios. ${error}`} onReintentar={recargar} /> : null;

  const alertas = [
    ...datos.contratos
      .filter((c) => c.manager_id === datos.yo)
      .map((c) => ({ tipo: 'Contrato', id: c.id, nombre: c.nombre, contacto_id: c.contacto_id, alerta: alertaContrato(c) })),
    ...datos.propuestas
      .filter((p) => p.manager_id === datos.yo)
      .map((p) => ({ tipo: 'Propuesta', id: p.id, nombre: p.nombre, contacto_id: p.contacto_id, alerta: alertaPropuesta(p) })),
  ]
    .flatMap((x) => (x.alerta ? [{ ...x, alerta: x.alerta }] : []))
    .sort((a, b) => compararAlertas(a.alerta, b.alerta));

  if (alertas.length === 0) return null;

  return (
    <Card className="mb-4 p-4">
      <h3 className="kicker mb-2">Negocios por atender · {alertas.length}</h3>
      <ul className="divide-y divide-ceramica-300">
        {alertas.slice(0, MAXIMO).map((a) => {
          const c = contactos.find((x) => x.id === a.contacto_id);
          return (
            <li key={`${a.tipo}-${a.id}`}>
              <Link href={`/contactos/${a.contacto_id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                <span className="min-w-0 break-words text-sm text-mbc">
                  <span className="font-semibold">{a.nombre}</span>
                  <span className="text-tinta"> · {a.tipo}{c && ` · ${c.empresa}`}</span>
                </span>
                <ChipAlerta alerta={a.alerta} />
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href="/proyectos" className="flex min-h-11 items-center text-sm font-semibold text-acento-600 underline">
        {alertas.length > MAXIMO ? `Ver las ${alertas.length - MAXIMO} restantes en Negocios` : 'Ir a Negocios'}
      </Link>
    </Card>
  );
}
