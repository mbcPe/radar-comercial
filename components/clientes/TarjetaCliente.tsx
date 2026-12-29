'use client';

import Link from 'next/link';
import { Card, Chip } from '@/components/ui/kit';
import { etiqueta, ROLES_COMPRA } from '@/lib/negocios';

export type Persona = {
  id: string;
  nombre: string;
  empresa: string | null;
  cargo: string | null;
  rol_compra: string | null;
  manager_id: string;
  archivado?: boolean | null;
};

export type Cliente = {
  clave: string;
  nombre: string;
  /** Todo el equipo: con esto se sabe si el cliente tiene decisor. */
  todas: Persona[];
  /** Las que entran en el alcance elegido. */
  visibles: Persona[];
  abiertas: number;
  faltaDecisor: boolean;
};

type Props = {
  cliente: Cliente;
  abierta: boolean;
  onAlternar: () => void;
  managers: Record<string, string>;
  yo: string;
  admin: boolean;
  guardando: Set<string>;
  errores: Record<string, string>;
  onRol: (persona: Persona, rol: string) => void;
};

export default function TarjetaCliente({
  cliente, abierta, onAlternar, managers, yo, admin, guardando, errores, onRol,
}: Props) {
  const { clave, nombre, todas, visibles, abiertas, faltaDecisor } = cliente;
  const idPanel = `cliente-${clave || 'sin-empresa'}`;
  const deOtros = todas.length - visibles.length;
  const definidos = ROLES_COMPRA.map((r) => ({
    ...r,
    quienes: todas.filter((p) => p.rol_compra === r.value).map((p) => p.nombre),
  })).filter((r) => r.quienes.length > 0);

  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={abierta}
        aria-controls={idPanel}
        className="block min-h-11 w-full p-4 text-left"
      >
        <span className="flex flex-wrap items-center gap-2">
          <span aria-hidden className="text-arena">{abierta ? '▾' : '▸'}</span>
          <span className="min-w-0 break-words text-base font-semibold text-mbc">{nombre}</span>
          <span className="text-xs text-arena">
            {visibles.length} {visibles.length === 1 ? 'contacto' : 'contactos'}
          </span>
          {abiertas > 0 && (
            <Chip color="mbc">{abiertas === 1 ? '1 propuesta abierta' : `${abiertas} propuestas abiertas`}</Chip>
          )}
        </span>
        {faltaDecisor && abiertas > 0 && (
          <span className="mt-2 block rounded-md bg-naranja-100 px-3 py-2 text-sm font-medium text-tinta">
            ⚠ Hay una propuesta abierta y no se sabe quién decide.
          </span>
        )}
        {clave !== '' && (
          <span className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-4">
            {/* Solo lo que ya se sabe: repetir "Sin definir" por cada rol tapaba lo importante */}
            {definidos.length === 0 && <span className="block text-sm text-arena">Sin roles asignados</span>}
            {definidos.map((r) => (
              <span key={r.value} className="block min-w-0 break-words text-sm">
                <span className="text-xs text-arena">{r.label}: </span>
                <span className="text-mbc">{r.quienes.join(', ')}</span>
              </span>
            ))}
          </span>
        )}
      </button>

      {abierta && (
        <div id={idPanel} className="border-t border-ceramica-300">
          <ul className="divide-y divide-ceramica-300">
            {visibles.map((p) => {
              const puede = admin || p.manager_id === yo;
              const duenio = managers[p.manager_id] ?? 'otra persona';
              const idRol = `rol-${p.id}`;
              return (
                <li key={p.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link href={`/contactos/${p.id}`} className="inline-flex min-h-11 items-center break-words text-sm font-medium text-mbc underline">
                      {p.nombre}
                    </Link>
                    <p className="break-words text-xs text-tinta">
                      {p.cargo || 'Sin cargo'} · Responsable: {duenio}
                    </p>
                  </div>
                  <div className="w-full sm:w-56">
                    {puede ? (
                      <>
                        <label htmlFor={idRol} className="mb-1 block text-xs text-arena">
                          Rol en la compra<span className="sr-only"> de {p.nombre}</span>
                        </label>
                        <select
                          id={idRol}
                          value={p.rol_compra ?? ''}
                          disabled={guardando.has(p.id)}
                          onChange={(e) => onRol(p, e.target.value)}
                          className="field min-h-11 disabled:opacity-60"
                        >
                          <option value="">Sin definir</option>
                          {ROLES_COMPRA.map((r) => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                      </>
                    ) : (
                      <p className="text-sm text-tinta">
                        Rol: {etiqueta(ROLES_COMPRA, p.rol_compra) || 'Sin definir'}
                        <span className="block text-xs text-arena">Lo cambia {duenio} o un administrador.</span>
                      </p>
                    )}
                    {errores[p.id] && (
                      <p role="alert" className="mt-1 text-xs" style={{ color: '#A62222' }}>{errores[p.id]}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {deOtros > 0 && (
            <p className="border-t border-ceramica-300 px-4 py-2 text-xs text-arena">
              Hay {deOtros} {deOtros === 1 ? 'contacto más' : 'contactos más'} del equipo. Cambia a «Equipo» para verlos.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
