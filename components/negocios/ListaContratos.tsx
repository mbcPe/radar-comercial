'use client';

import { useState } from 'react';
import { EmptyState, PageHeader } from '@/components/ui/kit';
import { useVista } from '@/lib/historial';
import { alertaContrato } from '@/lib/negocios';
import { useScope } from '@/lib/viewScope';
import { compararAlertas, ErrorCarga, useNegocios } from './comun';
import { CAMPO, Campo } from './formulario';
import { TarjetaContrato } from './Tarjetas';
import Ventanas, { type Abierta } from './Ventanas';

export default function ListaContratos() {
  const { datos, contactos, managers, cargando, error, recargar } = useNegocios();
  const { scope } = useScope();
  const [filtro, setFiltro] = useVista('negocios.contratos', 'vigentes');
  const [abierta, setAbierta] = useState<Abierta>(null);

  if (cargando) return <p className="p-6 text-sm text-tinta" role="status">Cargando contratos…</p>;

  const delAlcance = (datos?.contratos ?? []).filter((c) => scope === 'total' || c.manager_id === datos?.yo);
  const porAtender = delAlcance.filter((c) => alertaContrato(c)).length;
  const visibles = delAlcance
    .filter((c) => (filtro === 'todos' ? true : filtro === 'vigentes' ? c.estado === 'vigente' : alertaContrato(c) !== null))
    .sort((a, b) => compararAlertas(alertaContrato(a), alertaContrato(b)) || a.fecha_fin.localeCompare(b.fecha_fin));

  return (
    <div className="p-4 sm:p-6">
      <PageHeader
        kicker="Negocios"
        titulo="Contratos"
        bajada={scope === 'total' ? 'Los de todo el equipo' : 'Los que tienes a cargo'}
        acciones={
          datos && (
            <button type="button" onClick={() => setAbierta({ tipo: 'contrato' })} className="btn-primary min-h-11 px-4 text-sm">
              + Registrar contrato
            </button>
          )
        }
      />
      {error && <ErrorCarga mensaje={error} onReintentar={recargar} />}

      {datos && (
        <>
          <div className="mb-4 w-full sm:w-56">
            <Campo etiqueta="Mostrar">
              <select className={CAMPO} value={filtro} onChange={(e) => setFiltro(e.target.value)}>
                <option value="atender">Por atender ({porAtender})</option>
                <option value="vigentes">Vigentes</option>
                <option value="todos">Todos</option>
              </select>
            </Campo>
          </div>

          {visibles.length === 0 ? (
            <EmptyState titulo="No hay contratos en esta vista" detalle="Cambia el filtro o registra uno nuevo." />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {visibles.map((c) => (
                <TarjetaContrato
                  key={c.id}
                  contrato={c}
                  contacto={contactos.find((x) => x.id === c.contacto_id)}
                  responsable={managers.find((m) => m.id === c.manager_id)?.nombre}
                  puedeEditar={!c.restringido && (datos.admin || c.manager_id === datos.yo)}
                  onEditar={() => setAbierta({ tipo: 'contrato', contrato: c })}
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
