'use client';

import { useMemo } from 'react';
import { buscarDuplicados, TEXTO_MOTIVO, type ContactoComparable, type Motivo } from '@/lib/duplicados';
import { useContactosExistentes } from './AvisoParecidos';

type Fila = { nombre?: unknown; empresa?: unknown; email?: unknown; telefono?: unknown };

const texto = (v: unknown) => String(v ?? '').trim();

/** Cuántas filas del archivo se parecen a contactos que ya existen. No bloquea la importación. */
export default function RepetidosImportacion({ filas }: { filas: Fila[] }) {
  const existentes = useContactosExistentes(true);

  const repetidos = useMemo(() => {
    if (!existentes) return [];
    const nuevas = filas.map((f, i): ContactoComparable => ({
      id: `fila-${i}`,
      nombre: texto(f.nombre),
      empresa: texto(f.empresa),
      email: texto(f.email),
      telefono: texto(f.telefono),
    }));
    const porFila = new Map<string, { nuevo: ContactoComparable; existente: ContactoComparable; motivo: Motivo }>();
    for (const { a, b, motivo } of buscarDuplicados<ContactoComparable>([...nuevas, ...existentes])) {
      // Solo interesan los pares archivo ↔ cartera
      const aEsFila = a.id.startsWith('fila-');
      if (aEsFila === b.id.startsWith('fila-')) continue;
      const [nuevo, existente] = aEsFila ? [a, b] : [b, a];
      if (!porFila.has(nuevo.id)) porFila.set(nuevo.id, { nuevo, existente, motivo });
    }
    return [...porFila.values()];
  }, [existentes, filas]);

  return (
    <div aria-live="polite" className="mb-4 empty:mb-0">
      {!existentes ? (
        <p className="text-sm text-arena">Comparando con tus contactos…</p>
      ) : repetidos.length > 0 ? (
        <div className="rounded-md bg-naranja-100 p-3 text-sm text-tinta">
          <p className="font-semibold text-mbc">
            {repetidos.length === 1
              ? '1 fila podría ser un contacto que ya existe.'
              : `${repetidos.length} filas podrían ser contactos que ya existen.`}
          </p>
          <ul className="mt-1 space-y-1">
            {repetidos.slice(0, 5).map((r) => (
              <li key={r.nuevo.id} className="break-words">
                {r.nuevo.nombre} ↔ {r.existente.nombre} · {r.existente.empresa || 'Sin empresa'}{' '}
                <span className="text-xs">({TEXTO_MOTIVO[r.motivo]})</span>
              </li>
            ))}
          </ul>
          {repetidos.length > 5 && <p className="mt-1 text-xs">… y {repetidos.length - 5} más.</p>}
          <p className="mt-1 text-xs">Puedes importar igual y unificarlos después en «Posibles duplicados».</p>
        </div>
      ) : null}
    </div>
  );
}
