'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase';
import { motivoDuplicado, TEXTO_MOTIVO, type ContactoComparable } from '@/lib/duplicados';

type Existente = ContactoComparable & { archivado?: boolean | null };

/** Una sola carga de los contactos vigentes, al abrir la ventana. null mientras llega. */
export function useContactosExistentes(activo: boolean) {
  const supabase = createClient();
  const [lista, setLista] = useState<Existente[] | null>(null);

  useEffect(() => {
    if (!activo) return;
    let vigente = true;
    void (async () => {
      const { data } = await supabase.from('contactos').select('id, nombre, empresa, email, telefono, archivado');
      if (vigente) setLista(((data ?? []) as Existente[]).filter((c) => !c.archivado));
    })();
    return () => {
      vigente = false;
    };
  }, [activo, supabase]);

  return lista;
}

/** Aviso bajo el formulario de alta. Informa, no bloquea. */
export default function AvisoParecidos({ nuevo }: { nuevo: Omit<ContactoComparable, 'id'> }) {
  const existentes = useContactosExistentes(true);
  const { nombre, empresa, email, telefono } = nuevo;

  const parecidos = useMemo(() => {
    if (!existentes || !nombre.trim()) return [];
    const ficha = { id: '', nombre, empresa, email, telefono };
    return existentes
      .flatMap((c) => {
        const motivo = motivoDuplicado(ficha, c);
        return motivo ? [{ c, motivo }] : [];
      })
      .slice(0, 3);
  }, [existentes, nombre, empresa, email, telefono]);

  // La región vive siempre para que el lector de pantalla anuncie los cambios
  return (
    <div aria-live="polite" className="sm:col-span-2 empty:-mt-4">
      {parecidos.length > 0 && (
        <div className="rounded-md bg-naranja-100 p-3 text-sm text-tinta">
          <p className="font-semibold text-mbc">Puede que ya exista. Revisa antes de guardar:</p>
          <ul className="mt-1">
            {parecidos.map(({ c, motivo }) => (
              <li key={c.id} className="break-words">
                <Link href={`/contactos/${c.id}`} target="_blank" className="inline-flex min-h-11 items-center text-mbc underline">
                  {c.nombre} · {c.empresa || 'Sin empresa'}
                </Link>{' '}
                <span className="text-xs">({TEXTO_MOTIVO[motivo]})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
