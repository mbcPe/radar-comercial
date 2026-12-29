'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import Ventana from '@/components/ui/Ventana';
import { Chip, EmptyState } from '@/components/ui/kit';
import { clavePar, TEXTO_MOTIVO } from '@/lib/duplicados';
import { enviarDuplicado, type Accion } from '@/lib/duplicadosCliente';
import { etiqueta, ROLES_COMPRA } from '@/lib/negocios';
import { formatearFecha } from '@/lib/cartera';
import { MODO_DEMO } from '@/lib/modoDemo';
import type { FichaContacto, useDuplicados } from './useDuplicados';

type Props = {
  duplicados: ReturnType<typeof useDuplicados>;
  managers: Record<string, { nombre: string }>;
  onClose: () => void;
  /** Recarga la lista de contactos tras unificar o deshacer. */
  onCambio: () => void;
};

const CAMPOS: { titulo: string; valor: (c: FichaContacto) => string }[] = [
  { titulo: 'Nombre', valor: (c) => c.nombre },
  { titulo: 'Empresa', valor: (c) => c.empresa ?? '' },
  { titulo: 'Área', valor: (c) => c.area ?? '' },
  { titulo: 'Cargo', valor: (c) => c.cargo ?? '' },
  { titulo: 'Correo', valor: (c) => c.email ?? '' },
  { titulo: 'Teléfono', valor: (c) => c.telefono ?? '' },
  { titulo: 'País', valor: (c) => c.pais ?? '' },
  { titulo: 'Cumpleaños', valor: (c) => c.cumple ?? '' },
  { titulo: 'Rol de compra', valor: (c) => etiqueta(ROLES_COMPRA, c.rol_compra) },
  { titulo: 'Prioridad', valor: (c) => c.prioridad ?? '' },
  { titulo: 'Último contacto', valor: (c) => (c.last_touch ? formatearFecha(c.last_touch) : '') },
  { titulo: 'Próximo contacto', valor: (c) => (c.next_touch ? formatearFecha(c.next_touch) : '') },
  { titulo: 'Oportunidad', valor: (c) => c.oportunidad ?? '' },
];

const llenos = (c: FichaContacto) => CAMPOS.filter((f) => f.valor(c).trim() !== '').length;

export default function RevisionDuplicados({ duplicados, managers, onClose, onCambio }: Props) {
  const { pares, estado, error: errorCarga, recargar } = duplicados;
  const [abierto, setAbierto] = useState<string | null>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const enCurso = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<{ texto: string; fusionId?: string } | null>(null);

  const par = pares.find((p) => clavePar(p.a.id, p.b.id) === abierto);
  const responsable = (c: FichaContacto) => managers[c.manager_id]?.nombre ?? 'Sin responsable';

  /** Un solo envío a la vez: la referencia frena el doble toque antes de repintar. */
  async function enviar(cuerpo: Accion, texto: string) {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado(true);
    setError(null);
    const r = await enviarDuplicado(cuerpo);
    if (r.error !== null) {
      setError(r.error);
    } else {
      setHecho({
        texto: MODO_DEMO ? `${texto} (modo demo: no se guardó ningún cambio)` : texto,
        fusionId: cuerpo.accion === 'unificar' ? r.datos.fusion_id : undefined,
      });
      setAbierto(null);
      setElegido(null);
      await recargar();
      onCambio();
    }
    enCurso.current = false;
    setOcupado(false);
  }

  const mensajeError = error && (
    <p role="alert" className="rounded-md p-3 text-sm" style={{ backgroundColor: '#FBEBEB', color: '#A62222' }}>
      {error}
    </p>
  );

  let cuerpo;
  if (!estado) {
    cuerpo = errorCarga ? (
      <div className="space-y-3">
        <p role="alert" className="text-sm" style={{ color: '#A62222' }}>{errorCarga}</p>
        <button type="button" onClick={() => void recargar()} className="btn-ghost min-h-11 px-4 text-sm">
          Reintentar
        </button>
      </div>
    ) : (
      <p role="status" className="text-sm text-tinta">Buscando posibles duplicados…</p>
    );
  } else if (par) {
    const { a, b } = par;
    const principal = elegido === b.id ? b : elegido === a.id ? a : llenos(b) > llenos(a) ? b : a;
    const otro = principal.id === a.id ? b : a;
    const puede = estado.admin || (a.manager_id === estado.yo && b.manager_id === estado.yo);
    cuerpo = (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => { setAbierto(null); setElegido(null); setError(null); }}
          className="min-h-11 text-sm font-medium text-mbc underline"
        >
          ← Volver a la lista
        </button>
        <p className="text-sm text-tinta">
          Motivo: <strong className="text-mbc">{TEXTO_MOTIVO[par.motivo]}</strong>
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[a, b].map((c) => {
            const queda = c.id === principal.id;
            const contrario = c.id === a.id ? b : a;
            return (
              <section
                key={c.id}
                aria-label={`Ficha de ${c.nombre}`}
                className={`min-w-0 rounded-lg border-2 p-3 ${queda ? 'border-mbc' : 'border-ceramica-300'}`}
              >
                <button
                  type="button"
                  aria-pressed={queda}
                  onClick={() => setElegido(c.id)}
                  disabled={!puede || ocupado}
                  className={`min-h-11 w-full rounded-md border px-3 text-sm font-semibold ${
                    queda ? 'border-mbc bg-mbc text-white' : 'border-ceramica-300 bg-white text-mbc'
                  }`}
                >
                  {queda ? '✓ Se conserva' : 'Conservar esta ficha'}
                </button>
                <p className="mt-2 text-xs text-tinta">Responsable: {responsable(c)}</p>
                <dl className="mt-2 space-y-1">
                  {/* Lo que está vacío en las dos fichas no ayuda a decidir */}
                  {CAMPOS.filter((f) => f.valor(a).trim() || f.valor(b).trim()).map((f) => {
                    const v = f.valor(c);
                    const distinto = v.trim().toLowerCase() !== f.valor(contrario).trim().toLowerCase();
                    return (
                      <div key={f.titulo} className={`rounded px-2 py-1 ${distinto ? 'bg-naranja-100' : ''}`}>
                        <dt className="text-xs text-arena">
                          {f.titulo}
                          {distinto && <span className="font-semibold text-tinta"> · ≠ distinto</span>}
                        </dt>
                        <dd className="break-words text-sm text-mbc">{v || '—'}</dd>
                      </div>
                    );
                  })}
                </dl>
                <Link href={`/contactos/${c.id}`} target="_blank" className="mt-2 inline-flex min-h-11 items-center text-sm text-mbc underline">
                  Ver ficha (pestaña nueva)
                </Link>
              </section>
            );
          })}
        </div>
        {mensajeError}
        {puede ? (
          <>
            <p className="text-sm text-tinta">
              Su historial pasa al que conservas, se completan los datos vacíos y el otro se archiva. Puedes deshacerlo.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={ocupado}
                onClick={() => enviar({ accion: 'descartar', a_id: a.id, b_id: b.id }, 'Marcado: no son la misma persona.')}
                className="btn-ghost min-h-11 px-4 text-sm disabled:opacity-50"
              >
                No son la misma persona
              </button>
              <button
                type="button"
                disabled={ocupado}
                onClick={() =>
                  enviar(
                    { accion: 'unificar', principal_id: principal.id, duplicado_id: otro.id },
                    `Fichas unificadas en ${principal.nombre}.`
                  )
                }
                className="btn-primary min-h-11 px-4 text-sm disabled:opacity-50"
              >
                {ocupado ? 'Guardando…' : 'Unificar'}
              </button>
            </div>
          </>
        ) : (
          <p className="rounded-md bg-ceramica p-3 text-sm text-tinta">
            Uno de los contactos es de otra persona. Pide a un administrador que revise este par.
          </p>
        )}
      </div>
    );
  } else {
    cuerpo = (
      <div className="space-y-4">
        {hecho && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-verde-100 p-3 text-sm text-tinta">
            <span>{hecho.texto}</span>
            {hecho.fusionId && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => enviar({ accion: 'deshacer', fusion_id: hecho.fusionId! }, 'Unificación deshecha.')}
                className="btn-ghost min-h-11 px-4 text-sm"
              >
                Deshacer
              </button>
            )}
          </div>
        )}
        {mensajeError}
        {errorCarga && <p role="alert" className="text-sm" style={{ color: '#A62222' }}>{errorCarga}</p>}
        {pares.length === 0 ? (
          <EmptyState titulo="No hay posibles duplicados" detalle="Cuando dos fichas se parezcan, aparecerán aquí." />
        ) : (
          <ul className="divide-y divide-ceramica-300 rounded-lg border border-ceramica-300">
            {pares.map((p) => {
              const k = clavePar(p.a.id, p.b.id);
              return (
                <li key={k} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="break-words text-sm font-medium text-mbc">
                      {p.a.nombre} · {p.b.nombre}
                    </p>
                    <p className="break-words text-xs text-tinta">{p.a.empresa || 'Sin empresa'}</p>
                    <div className="mt-1">
                      <Chip color="mbc">{TEXTO_MOTIVO[p.motivo]}</Chip>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setAbierto(k); setElegido(null); setError(null); setHecho(null); }}
                    className="btn-ghost min-h-11 px-4 text-sm"
                    aria-label={`Revisar ${p.a.nombre} y ${p.b.nombre}`}
                  >
                    Revisar
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {estado.fusiones.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-mbc">Unificaciones recientes</h3>
            <ul className="divide-y divide-ceramica-300 rounded-lg border border-ceramica-300">
              {estado.fusiones.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <p className="min-w-0 flex-1 basis-48 break-words text-sm text-tinta">
                    {f.duplicado} → <strong className="text-mbc">{f.principal}</strong>
                    <span className="block text-xs text-arena">{f.empresa || 'Sin empresa'}</span>
                  </p>
                  {f.puede_deshacer && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => enviar({ accion: 'deshacer', fusion_id: f.id }, 'Unificación deshecha.')}
                      className="btn-ghost min-h-11 px-4 text-sm disabled:opacity-50"
                      aria-label={`Deshacer la unificación de ${f.duplicado} en ${f.principal}`}
                    >
                      Deshacer
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  return (
    <Ventana titulo="Posibles duplicados" onClose={() => !ocupado && onClose()} ancho="sm:max-w-3xl">
      <div className="p-4 sm:p-6">{cuerpo}</div>
    </Ventana>
  );
}
