'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase';
import { useScope } from '@/lib/viewScope';
import { useVista } from '@/lib/historial';
import { explicarError } from '@/lib/lenguaje';
import { estaAbierta, type Propuesta } from '@/lib/negocios';
import { CON_CRM } from '@/lib/duplicadosCliente';
import { MODO_DEMO } from '@/lib/modoDemo';
import { CONTACTOS, MANAGERS, USUARIO_DEMO } from '@/lib/demoData';
import { Card, cx, EmptyState, PageHeader } from '@/components/ui/kit';
import TarjetaCliente, { type Persona } from '@/components/clientes/TarjetaCliente';
import { agruparClientes, type PropuestaAbierta } from '@/components/clientes/agrupar';

const URL_NEGOCIOS = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/api/negocios`;

/** Propuestas ficticias de la demo, sobre contactos ficticios. */
const PROPUESTAS_DEMO: PropuestaAbierta[] = [
  { contacto_id: 'c1', manager_id: USUARIO_DEMO.id },
  { contacto_id: 'c4', manager_id: USUARIO_DEMO.id },
];

/** null si no se pudieron leer: la pantalla lo avisa en vez de dar por hecho que no hay. */
async function leerAbiertas(): Promise<PropuestaAbierta[] | null> {
  if (MODO_DEMO) return PROPUESTAS_DEMO;
  try {
    const r = await fetch(URL_NEGOCIOS, { cache: 'no-store' });
    const j = (await r.json()) as { propuestas?: Propuesta[]; error?: string };
    if (!r.ok || !j.propuestas) return null;
    return j.propuestas.filter(estaAbierta);
  } catch {
    return null;
  }
}

export default function ClientesPage() {
  const supabase = createClient();
  const { scope } = useScope();
  const [yo, setYo] = useState('');
  const [admin, setAdmin] = useState(false);
  const [contactos, setContactos] = useState<Persona[]>([]);
  const [managers, setManagers] = useState<Record<string, string>>({});
  const [abiertas, setAbiertas] = useState<PropuestaAbierta[] | null>([]);
  const [cargando, setCargando] = useState(CON_CRM);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState<Set<string>>(new Set());
  const [errores, setErrores] = useState<Record<string, string>>({});

  const [busqueda, setBusqueda] = useVista('clientes.busqueda', '');
  const [soloSinDecisor, setSoloSinDecisor] = useVista('clientes.sinDecisor', false);
  const [abierto, setAbierto] = useVista<string | null>('clientes.abierto', null);

  const cargar = useCallback(async () => {
    if (MODO_DEMO) {
      setYo(USUARIO_DEMO.id);
      setAdmin(Boolean(USUARIO_DEMO.es_admin));
      setContactos(CONTACTOS as unknown as Persona[]);
      setManagers(Object.fromEntries(Object.entries(MANAGERS).map(([id, m]) => [id, m.nombre])));
      setAbiertas(await leerAbiertas());
      setCargando(false);
      return;
    }
    const fallo = (e: { message?: string } | null) => {
      const legible = explicarError(e, 'cargar los clientes');
      setError(`${legible.titulo} ${legible.sugerencia}`);
      setCargando(false);
    };
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return fallo({ message: 'not authenticated' });
    const [me, lista, equipo, propuestas] = await Promise.all([
      supabase.from('managers').select('id, es_admin').eq('email', user.email!).single(),
      supabase.from('contactos').select('id, nombre, empresa, cargo, rol_compra, manager_id, archivado'),
      supabase.from('managers').select('id, nombre'),
      leerAbiertas(),
    ]);
    if (me.error || lista.error) return fallo(me.error ?? lista.error);
    setYo(me.data.id);
    setAdmin(Boolean(me.data.es_admin));
    setContactos((lista.data ?? []) as Persona[]);
    setManagers(Object.fromEntries((equipo.data ?? []).map((m) => [m.id, m.nombre])));
    setAbiertas(propuestas);
    setError(null);
    setCargando(false);
  }, [supabase]);

  useEffect(() => {
    // La carga es asíncrona: el estado cambia cuando responde el servidor
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (CON_CRM) void cargar();
  }, [cargar]);

  const clientes = useMemo(
    () => agruparClientes(contactos, abiertas ?? [], scope, yo),
    [contactos, abiertas, scope, yo]
  );

  const q = busqueda.trim().toLowerCase();
  const filtrados = clientes.filter(
    (c) =>
      (!soloSinDecisor || c.faltaDecisor) &&
      (!q || c.nombre.toLowerCase().includes(q) || c.visibles.some((p) => p.nombre.toLowerCase().includes(q)))
  );
  const porResolver = clientes.filter((c) => c.abiertas > 0 && c.faltaDecisor).length;

  /** Se muestra al instante y se revierte si el servidor no lo guarda. */
  async function asignarRol(persona: Persona, valor: string) {
    const nuevo = valor || null;
    const anterior = persona.rol_compra;
    const poner = (rol: string | null) =>
      setContactos((lista) => lista.map((c) => (c.id === persona.id ? { ...c, rol_compra: rol } : c)));
    poner(nuevo);
    setGuardando((s) => new Set(s).add(persona.id));
    setErrores((e) => ({ ...e, [persona.id]: '' }));

    const { error: fallo } = MODO_DEMO
      ? { error: null }
      : await supabase.from('contactos').update({ rol_compra: nuevo }).eq('id', persona.id);

    if (fallo) {
      poner(anterior);
      setErrores((e) => ({ ...e, [persona.id]: 'No se guardó el rol. Vuelve a intentarlo.' }));
    }
    setGuardando((s) => {
      const copia = new Set(s);
      copia.delete(persona.id);
      return copia;
    });
  }

  if (!CON_CRM) {
    return <EmptyState titulo="Clientes no está disponible en esta versión" />;
  }
  if (cargando) {
    return <p role="status" className="p-6 text-sm text-tinta">Cargando clientes…</p>;
  }

  return (
    <div className="mx-auto max-w-[1180px] p-4 sm:p-6">
      <PageHeader
        kicker="Cartera"
        titulo="Clientes"
        bajada={
          porResolver > 0
            ? `${porResolver} ${porResolver === 1 ? 'cliente tiene' : 'clientes tienen'} propuesta abierta sin decisor identificado`
            : 'Quién decide, influye, usa y compra en cada empresa'
        }
      />

      {error ? (
        <Card className="p-4">
          <p role="alert" className="text-sm" style={{ color: '#A62222' }}>{error}</p>
          <button
            type="button"
            onClick={() => { setError(null); setCargando(true); void cargar(); }}
            className="btn-ghost mt-3 min-h-11 px-4 text-sm"
          >
            Reintentar
          </button>
        </Card>
      ) : (
        <>
          {abiertas === null && (
            <p role="alert" className="mb-3 rounded-md bg-naranja-100 p-3 text-sm text-tinta">
              No pudimos leer las propuestas: faltan los avisos de propuesta abierta sin decisor. Recarga la página.
            </p>
          )}
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label htmlFor="buscar-cliente" className="mb-1 block text-xs font-medium text-tinta">
                Buscar por empresa o persona
              </label>
              <input
                id="buscar-cliente"
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="field min-h-11"
              />
            </div>
            <button
              type="button"
              aria-pressed={soloSinDecisor}
              onClick={() => setSoloSinDecisor(!soloSinDecisor)}
              className={cx(
                'min-h-11 rounded-[10px] border px-4 text-sm font-semibold',
                soloSinDecisor ? 'border-mbc bg-mbc text-white' : 'border-ceramica-300 bg-white text-mbc'
              )}
            >
              {soloSinDecisor ? '✓ ' : ''}Falta decisor
            </button>
          </div>

          <p role="status" className="mb-2 text-xs text-arena">
            {filtrados.length} {filtrados.length === 1 ? 'resultado' : 'resultados'}
          </p>

          {filtrados.length === 0 ? (
            <Card>
              <EmptyState
                titulo={clientes.length === 0 ? 'Todavía no hay clientes en esta vista' : 'Ningún cliente coincide'}
                detalle={clientes.length === 0 ? 'Aparecen a partir de la empresa de cada contacto.' : undefined}
                accion={
                  clientes.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => { setBusqueda(''); setSoloSinDecisor(false); }}
                      className="btn-ghost min-h-11 px-4 text-sm"
                    >
                      Limpiar filtros
                    </button>
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <ul className="space-y-3">
              {filtrados.map((c) => (
                <li key={c.clave}>
                  <TarjetaCliente
                    cliente={c}
                    abierta={abierto === c.clave}
                    onAlternar={() => setAbierto(abierto === c.clave ? null : c.clave)}
                    managers={managers}
                    yo={yo}
                    admin={admin}
                    guardando={guardando}
                    errores={errores}
                    onRol={asignarRol}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
