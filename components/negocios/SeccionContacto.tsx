'use client';

/** Propuestas y contratos de un contacto, en su ficha. */

import { useState } from 'react';
import { MODO_D1, MODO_DEMO } from '@/lib/modoDemo';
import { ErrorCarga, useNegocios, type ContactoMin } from './comun';
import { TarjetaContrato, TarjetaPropuesta } from './Tarjetas';
import Ventanas, { type Abierta } from './Ventanas';

type Props = { contacto: ContactoMin; onCambio: () => void };

export default function SeccionContacto(props: Props) {
  if (!MODO_D1 && !MODO_DEMO) return null;
  return <Contenido {...props} />;
}

function Contenido({ contacto, onCambio }: Props) {
  const { datos, contactos, managers, cargando, error, recargar } = useNegocios();
  const [abierta, setAbierta] = useState<Abierta>(null);

  const propuestas = (datos?.propuestas ?? []).filter((p) => p.contacto_id === contacto.id);
  const contratos = (datos?.contratos ?? []).filter((c) => c.contacto_id === contacto.id);
  const nombreDe = (id: string) => managers.find((m) => m.id === id)?.nombre;
  const crear = Boolean(datos) && !contacto.archivado;

  return (
    <section aria-label="Propuestas y contratos" className="rounded-xl border border-ceramica-300 bg-white p-4">
      <h3 className="mb-3 text-sm font-medium text-mbc">Propuestas y contratos</h3>
      {crear && (
        <div className="mb-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setAbierta({ tipo: 'propuesta' })} className="btn-ghost min-h-11 px-4 text-sm">
            + Propuesta
          </button>
          <button type="button" onClick={() => setAbierta({ tipo: 'contrato' })} className="btn-ghost min-h-11 px-4 text-sm">
            + Contrato
          </button>
        </div>
      )}
      {error && <ErrorCarga mensaje={error} onReintentar={recargar} />}
      {cargando ? (
        <p className="text-sm text-tinta" role="status">Cargando…</p>
      ) : (
        datos && (
          <>
            {propuestas.length + contratos.length === 0 && (
              <p className="text-sm text-tinta">Sin propuestas ni contratos.</p>
            )}
            <div className="space-y-2">
              {propuestas.map((p) => (
                <TarjetaPropuesta
                  key={p.id}
                  propuesta={p}
                  responsable={nombreDe(p.manager_id)}
                  puedeEditar={!p.restringido && (datos.admin || p.manager_id === datos.yo)}
                  onEditar={() => setAbierta({ tipo: 'propuesta', propuesta: p })}
                />
              ))}
              {contratos.map((c) => (
                <TarjetaContrato
                  key={c.id}
                  contrato={c}
                  responsable={nombreDe(c.manager_id)}
                  puedeEditar={!c.restringido && (datos.admin || c.manager_id === datos.yo)}
                  onEditar={() => setAbierta({ tipo: 'contrato', contrato: c })}
                />
              ))}
            </div>
            <Ventanas
              abierta={abierta}
              onCambiar={setAbierta}
              contactoFijo={contacto}
              contactos={contactos}
              managers={managers}
              yo={datos.yo}
              admin={datos.admin}
              onSaved={() => {
                void recargar();
                onCambio();
              }}
            />
          </>
        )
      )}
    </section>
  );
}
