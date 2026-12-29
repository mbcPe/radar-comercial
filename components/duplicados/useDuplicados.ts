'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase';
import { buscarDuplicados } from '@/lib/duplicados';
import { CON_CRM, leerDuplicados, type EstadoDuplicados } from '@/lib/duplicadosCliente';
import { MODO_DEMO } from '@/lib/modoDemo';
import { CONTACTOS } from '@/lib/demoData';

export type FichaContacto = {
  id: string;
  nombre: string;
  empresa: string | null;
  area?: string | null;
  cargo?: string | null;
  email?: string | null;
  telefono?: string | null;
  pais?: string | null;
  cumple?: string | null;
  oportunidad?: string | null;
  rol_compra?: string | null;
  prioridad?: string | null;
  last_touch?: string | null;
  next_touch?: string | null;
  manager_id: string;
  archivado?: boolean | null;
};

const COLUMNAS =
  'id, nombre, empresa, area, cargo, email, telefono, pais, cumple, oportunidad, rol_compra, prioridad, last_touch, next_touch, manager_id, archivado';

/** En la demo se agrega una ficha repetida para poder mostrar la revisión. */
function contactosDemo(): FichaContacto[] {
  const base = CONTACTOS as unknown as FichaContacto[];
  return [...base, { ...base[0], id: 'demo-repetido', email: null, cargo: null }];
}

/**
 * Pares posibles entre los contactos de todo el equipo (no depende del alcance).
 * `version`: la lista de la pantalla (null mientras carga); al cambiar se vuelve a consultar.
 */
export function useDuplicados(version: unknown) {
  const supabase = createClient();
  const [contactos, setContactos] = useState<FichaContacto[]>([]);
  const [estado, setEstado] = useState<EstadoDuplicados | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    if (!CON_CRM) return;
    const [consulta, dup] = await Promise.all([
      MODO_DEMO
        ? Promise.resolve({ data: contactosDemo(), error: null })
        : supabase.from('contactos').select(COLUMNAS),
      leerDuplicados(),
    ]);
    if (consulta.error || dup.error !== null) {
      setError(dup.error ?? 'No se pudieron leer los contactos.');
      return;
    }
    setContactos(((consulta.data ?? []) as unknown as FichaContacto[]).filter((c) => !c.archivado));
    setEstado(dup.datos);
    setError(null);
  }, [supabase]);

  useEffect(() => {
    // La carga es asíncrona: el estado cambia cuando responde el servidor
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (version !== null) void recargar();
  }, [recargar, version]);

  const pares = useMemo(() => {
    if (!estado) return [];
    return buscarDuplicados(contactos, new Set(estado.descartados)).filter(
      ({ a, b }) => estado.admin || a.manager_id === estado.yo || b.manager_id === estado.yo
    );
  }, [contactos, estado]);

  return { pares, estado, error, recargar };
}
