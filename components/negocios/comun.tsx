'use client';

/** Piezas compartidas por las pantallas de propuestas y contratos. */

import { useCallback, useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';
import { CONTACTOS, MANAGERS_LISTA } from '@/lib/demoData';
import { MODO_DEMO } from '@/lib/modoDemo';
import { formatearImporte, type Alerta } from '@/lib/negocios';
import { leerNegocios, type DatosNegocios } from '@/lib/negociosCliente';
import { Chip } from '@/components/ui/kit';

export type ContactoMin = {
  id: string;
  nombre: string;
  empresa: string;
  manager_id: string;
  archivado?: boolean | number | null;
};
export type ManagerMin = { id: string; nombre: string; activo?: boolean | number | null };

/** Negocios más los contactos y el equipo, para poner nombres. */
export function useNegocios() {
  const supabase = createClient();
  const [datos, setDatos] = useState<DatosNegocios | null>(null);
  const [contactos, setContactos] = useState<ContactoMin[]>([]);
  const [managers, setManagers] = useState<ManagerMin[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    const [negocios, personas] = await Promise.all([leerNegocios(), leerPersonas(supabase)]);
    // Si falla una recarga se conserva lo que ya estaba en pantalla
    if (negocios.datos) setDatos(negocios.datos);
    if (personas) {
      setContactos(personas.contactos);
      setManagers(personas.managers);
    }
    setError(negocios.error ?? (personas ? null : 'No se pudieron cargar los contactos.'));
    setCargando(false);
  }, [supabase]);

  useEffect(() => {
    // El estado cambia después de la respuesta, no durante el efecto
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recargar();
  }, [recargar]);

  return { datos, contactos, managers, cargando, error, recargar };
}

async function leerPersonas(supabase: ReturnType<typeof createClient>) {
  if (MODO_DEMO) {
    return { contactos: CONTACTOS as ContactoMin[], managers: MANAGERS_LISTA as ManagerMin[] };
  }
  try {
    const [c, m] = await Promise.all([
      supabase.from('contactos').select('id, nombre, empresa, manager_id, archivado'),
      supabase.from('managers').select('id, nombre, activo'),
    ]);
    if (c.error || m.error) return null;
    return { contactos: (c.data ?? []) as ContactoMin[], managers: (m.data ?? []) as ManagerMin[] };
  } catch {
    return null;
  }
}

export function Importe({ monto, moneda, restringido }: { monto: number | null; moneda: string; restringido: boolean }) {
  if (restringido) return <span className="text-xs text-arena">Monto reservado</span>;
  if (monto === null) return <span className="text-xs text-arena">Sin monto</span>;
  return <span className="tnum text-sm font-semibold text-mbc">{formatearImporte(monto, moneda)}</span>;
}

/** El nivel se dice con texto e ícono, no solo con color. */
export function ChipAlerta({ alerta }: { alerta: Alerta }) {
  const alto = alerta.nivel === 'alto';
  return (
    <Chip color={alto ? 'rezagado' : 'proximo'}>
      <span aria-hidden="true">{alto ? '▲' : '●'}</span>
      <span className="whitespace-normal">
        {alto ? 'Urgente' : 'Atención'}: {alerta.texto}
      </span>
    </Chip>
  );
}

/** Orden: lo urgente primero; sin alerta al final. */
export function compararAlertas(a: Alerta | null, b: Alerta | null): number {
  const peso = (x: Alerta | null) => (x === null ? 2 : x.nivel === 'alto' ? 0 : 1);
  return peso(a) - peso(b) || (a?.dias ?? 0) - (b?.dias ?? 0);
}

export function ErrorCarga({ mensaje, onReintentar }: { mensaje: string; onReintentar: () => void }) {
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rezagado-soft p-3 text-sm" style={{ color: '#A62222' }}>
      <span>{mensaje}</span>
      <button type="button" onClick={onReintentar} className="btn-ghost min-h-11 px-4 text-sm">
        Reintentar
      </button>
    </div>
  );
}
