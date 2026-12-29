'use client';

import { useState } from 'react';
import { EmptyState, PageHeader } from '@/components/ui/kit';
import { useVista } from '@/lib/historial';
import { alertaPropuesta, estaAbierta, ETAPAS, formatearImporte, totalesPorMoneda } from '@/lib/negocios';
import { useScope } from '@/lib/viewScope';
import { compararAlertas, ErrorCarga, useNegocios } from './comun';
import { CAMPO, Campo } from './formulario';
import { TarjetaPropuesta } from './Tarjetas';
import Ventanas, { type Abierta } from './Ventanas';

export default function ListaPropuestas() {
  const { datos, contactos, managers, cargando, error, recargar } = useNegocios();
  const { scope } = useScope();
  const [filtro, setFiltro] = useVista('negocios.etapa', 'abiertas');
  const [abierta, setAbierta] = useState<Abierta>(null);

  if (cargando) return <p className="p-6 text-sm text-tinta" role="status">Cargando propuestas…</p>;

  const delAlcance = (datos?.propuestas ?? []).filter((p) => scope === 'total' || p.manager_id === datos?.yo);
  const abiertas = delAlcance.filter(estaAbierta);
  const totales = totalesPorMoneda(abiertas.filter((p) => !p.restringido));
  const ocultos = abiertas.filter((p) => p.restringido).length;
  const visibles = delAlcance
    .filter((p) => (filtro === 'todas' ? true : filtro === 'abiertas' ? estaAbierta(p) : p.etapa === filtro))
    .sort(
      (a, b) =>
        Number(!estaAbierta(a)) - Number(!estaAbierta(b)) ||
        compararAlertas(alertaPropuesta(a), alertaPropuesta(b)) ||
        (a.proxima_fecha ?? '').localeCompare(b.proxima_fecha ?? '') ||
        (b.fecha_cierre ?? '').localeCompare(a.fecha_cierre ?? '')
    );

  return (
    <div className="p-4 sm:p-6">
      <PageHeader
        kicker="Negocios"
        titulo="Propuestas"
        bajada={scope === 'total' ? 'Las de todo el equipo' : 'Las que tienes a cargo'}
        acciones={
          datos && (
            <button type="button" onClick={() => setAbierta({ tipo: 'propuesta' })} className="btn-primary min-h-11 px-4 text-sm">
              + Nueva propuesta
            </button>
          )
        }
      />
      {error && <ErrorCarga mensaje={error} onReintentar={recargar} />}

      {datos && (
        <>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-tinta">Total abierto</div>
              <div className="tnum text-lg font-semibold text-mbc">
                {totales.length
                  ? totales.map((t) => formatearImporte(t.total, t.moneda)).join('  |  ')
                  : 'Sin montos registrados'}
              </div>
              {ocultos > 0 && (
                <p className="text-xs text-arena">
                  No incluye {ocultos} {ocultos === 1 ? 'propuesta' : 'propuestas'} con monto reservado de otras personas.
                </p>
              )}
            </div>
            <div className="w-full sm:w-56">
              <Campo etiqueta="Etapa">
                <select className={CAMPO} value={filtro} onChange={(e) => setFiltro(e.target.value)}>
                  <option value="abiertas">Abiertas</option>
                  {ETAPAS.map((x) => (
                    <option key={x.value} value={x.value}>{x.label}</option>
                  ))}
                  <option value="todas">Todas</option>
                </select>
              </Campo>
            </div>
          </div>

          {visibles.length === 0 ? (
            <EmptyState titulo="No hay propuestas en esta vista" detalle="Cambia el filtro o registra una nueva." />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {visibles.map((p) => (
                <TarjetaPropuesta
                  key={p.id}
                  propuesta={p}
                  contacto={contactos.find((c) => c.id === p.contacto_id)}
                  responsable={managers.find((m) => m.id === p.manager_id)?.nombre}
                  puedeEditar={!p.restringido && (datos.admin || p.manager_id === datos.yo)}
                  onEditar={() => setAbierta({ tipo: 'propuesta', propuesta: p })}
                />
              ))}
            </div>
          )}

          <Ventanas
            abierta={abierta}
            onCambiar={setAbierta}
            contactos={contactos}
            managers={managers}
            yo={datos.yo}
            admin={datos.admin}
            onSaved={recargar}
          />
        </>
      )}
    </div>
  );
}
