'use client';

import { Fragment, useEffect, useState } from 'react';
import { useVista, vistaGuardada } from '@/lib/historial';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { areaDe, compararArea, tieneSubgrupos } from '@/lib/areas';
import { useScope } from '@/lib/viewScope';
import { CON_CRM } from '@/lib/duplicadosCliente';
import { useDuplicados } from '@/components/duplicados/useDuplicados';
import RevisionDuplicados from '@/components/duplicados/RevisionDuplicados';
import ModalNuevoContacto from '@/components/ModalNuevoContacto';
import ModalRegistrarAccion from '@/components/ModalRegistrarAccion';
import ModalEditarContacto from '@/components/ModalEditarContacto';
import ModalImportarContactos from '@/components/ModalImportarContactos';
import BarraBloque, { Casilla } from '@/components/contactos/BarraBloque';
import { MODO_DEMO } from '@/lib/modoDemo';
import { CONTACTOS, MANAGERS, USUARIO_DEMO } from '@/lib/demoData';
import { diasHasta, diasHastaCumple, formatearFecha, problemaFecha, TEXTO_PROBLEMA } from '@/lib/cartera';

type Contacto = {
  id: string;
  nombre: string;
  empresa: string;
  area?: string | null;
  pais: string | null;
  cargo: string | null;
  prioridad: string;
  last_touch: string | null;
  next_touch: string | null;
  estado: string;
  pausa_hasta: string | null;
  oportunidad: string | null;
  manager_id: string;
  cumple: string | null;
  archivado?: boolean | null;
  email?: string | null;
  telefono?: string | null;
  rol_compra?: string | null;
};

type Manager = {
  id: string;
  nombre: string;
  iniciales: string;
};

type Categoria = 'sinfecha' | 'rezagado' | 'proximo' | 'aldia' | 'pausa';

function categoriaContacto(c: Contacto): Categoria {
  if (c.estado === 'pausa') return 'pausa';
  const dias = diasHasta(c.next_touch);
  // Sin fecha válida ya no cuenta como "al día": así no se pierde de vista
  if (dias === null) return 'sinfecha';
  if (dias < -7) return 'rezagado';
  if (dias <= 14) return 'proximo';
  return 'aldia';
}

const ESTADOS = {
  sinfecha: { label: 'Sin fecha', bg: '#FBEBEB', text: '#A62222' },
  rezagado: { label: 'Rezagado', bg: '#EAF2FE', text: '#A62222' },
  proximo: { label: 'Próximo', bg: '#FDF0E1', text: '#9A5400' },
  aldia: { label: 'Al día', bg: '#E7F6EE', text: '#1E6B3C' },
  pausa: { label: 'En pausa', bg: '#E2F4F8', text: '#0A6C7E' },
};

function formatearCorto(fecha: string | null): string {
  return formatearFecha(fecha, { day: '2-digit', month: 'short' });
}

/** Filtros que no son categorías del semáforo. */
const FILTROS_EXTRA = ['revisar', 'archivados'];

export default function ContactosPage() {
  const router = useRouter();
  const supabase = createClient();
  const { scope } = useScope();
  const [managerId, setManagerId] = useState<string | null>(null);
  const [contactos, setContactos] = useState<Contacto[]>([]);
  const [managers, setManagers] = useState<Record<string, Manager>>({});
  const [loading, setLoading] = useState(true);
  const [modalNuevoAbierto, setModalNuevoAbierto] = useState(false);
  const [modalAccionAbierto, setModalAccionAbierto] = useState(false);
  const [modalEditarAbierto, setModalEditarAbierto] = useState(false);
  const [modalImportarAbierto, setModalImportarAbierto] = useState(false);
  const [contactoSeleccionado, setContactoSeleccionado] = useState<Contacto | null>(null);

  // Filtros del toolbar: se conservan al volver con Atrás desde una ficha
  const [busqueda, setBusqueda] = useVista('contactos.busqueda', '');
  const [filtroPrioridad, setFiltroPrioridad] = useVista('contactos.prioridad', 'todos');
  const [filtroPais, setFiltroPais] = useVista('contactos.pais', 'todos');
  const [filtroManager, setFiltroManager] = useVista('contactos.manager', 'todos');
  const [filtroEstado, setFiltroEstado] = useVista('contactos.estado', 'todos');
  /** Muestra la tabla ordenada por empresa, con un título por cliente. */
  const [agruparCliente, setAgruparCliente] = useVista('contactos.agrupar', false);
  /** Ids marcados para acciones en bloque; siempre se limita a lo que se ve. */
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [aviso, setAviso] = useState<string | null>(null);
  const [revisandoDuplicados, setRevisandoDuplicados] = useState(false);
  const duplicados = useDuplicados(loading ? null : contactos);

  // El semáforo del radar enlaza aquí con ?estado=rezagado|proximo|aldia|pausa
  useEffect(() => {
    if (vistaGuardada('contactos.estado') !== undefined) return; // al volver manda lo que eligió la persona
    const p = new URLSearchParams(window.location.search).get('estado');
    if (p && ['sinfecha', 'rezagado', 'proximo', 'aldia', 'pausa', ...FILTROS_EXTRA].includes(p)) setFiltroEstado(p);
  }, []);

  async function loadContactos(mgrId: string, currentScope: string) {
    if (MODO_DEMO) {
      setContactos(
        currentScope === 'propia' ? CONTACTOS.filter((c) => c.manager_id === mgrId) : CONTACTOS
      );
      return;
    }

    // rol_compra solo existe en la versión Cloudflare
    const columnas = 'id, nombre, empresa, area, pais, cargo, prioridad, last_touch, next_touch, estado, pausa_hasta, oportunidad, manager_id, cumple, archivado, email, telefono';
    let query = supabase
      .from('contactos')
      .select(CON_CRM ? `${columnas}, rol_compra` : columnas);

    if (currentScope === 'propia') {
      query = query.eq('manager_id', mgrId);
    }

    const { data } = await query;
    setContactos((data || []) as unknown as Contacto[]);
  }

  async function loadManagers() {
    const { data } = await supabase
      .from('managers')
      .select('id, nombre, iniciales')
      .eq('activo', true);

    const mapManagers: Record<string, Manager> = {};
    data?.forEach(m => { mapManagers[m.id] = m; });
    setManagers(mapManagers);
  }

  useEffect(() => {
    async function loadData() {
      if (MODO_DEMO) {
        setManagerId(USUARIO_DEMO.id);
        setManagers(MANAGERS);
        await loadContactos(USUARIO_DEMO.id, scope);
        setLoading(false);
        return;
      }

      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) return;

      const { data: managerData } = await supabase
        .from('managers')
        .select('id')
        .eq('email', authUser.email)
        .single();

      if (managerData) {
        setManagerId(managerData.id);
        await loadContactos(managerData.id, scope);
        await loadManagers();
      }
      setLoading(false);
    }
    loadData();
  }, [supabase]);

  useEffect(() => {
    if (managerId) {
      loadContactos(managerId, scope);
    }
  }, [scope, managerId]);

  if (loading) {
    return <div className="p-6 text-tinta text-sm">Cargando contactos...</div>;
  }

  let filtrados = contactos;

  if (busqueda) {
    const q = busqueda.toLowerCase();
    filtrados = filtrados.filter(c =>
      c.nombre.toLowerCase().includes(q) ||
      c.empresa.toLowerCase().includes(q)
    );
  }

  if (filtroPrioridad !== 'todos') {
    filtrados = filtrados.filter(c => c.prioridad === filtroPrioridad);
  }

  if (filtroPais !== 'todos') {
    filtrados = filtrados.filter(c => c.pais === filtroPais);
  }

  if (filtroManager !== 'todos') {
    filtrados = filtrados.filter(c => c.manager_id === filtroManager);
  }

  // Los archivados solo se ven en su propio filtro
  filtrados = filtrados.filter((c) => (filtroEstado === 'archivados') === Boolean(c.archivado));

  if (filtroEstado === 'revisar') {
    filtrados = filtrados.filter((c) => problemaFecha(c) !== null);
  } else if (filtroEstado !== 'todos' && filtroEstado !== 'archivados') {
    filtrados = filtrados.filter(c => categoriaContacto(c) === filtroEstado);
  }

  const activos = contactos.filter((c) => !c.archivado);
  const porRevisar = activos.filter((c) => problemaFecha(c) !== null).length;
  const archivados = contactos.length - activos.length;

  const ordenados = [...filtrados].sort((a, b) => {
    const catA = categoriaContacto(a);
    const catB = categoriaContacto(b);

    const orden = { sinfecha: 0, rezagado: 1, proximo: 2, aldia: 3, pausa: 4 };
    if (orden[catA] !== orden[catB]) {
      return orden[catA] - orden[catB];
    }

    return (diasHasta(a.next_touch) ?? 0) - (diasHasta(b.next_touch) ?? 0);
  });

  // La selección solo puede contener lo que se ve: al cambiar filtros o alcance se quita el resto
  /** Orden de las filas; con "Agrupar por cliente" van juntas las de cada empresa y área. */
  const enFilas = agruparCliente
    ? [...ordenados].sort(
        (a, b) =>
          (a.empresa || '~').localeCompare(b.empresa || '~', 'es', { sensitivity: 'base' }) ||
          compararArea(a, b)
      )
    : ordenados;

  const idsVisibles = new Set(ordenados.map((c) => c.id));
  if ([...seleccion].some((id) => !idsVisibles.has(id))) {
    setSeleccion(new Set([...seleccion].filter((id) => idsVisibles.has(id))));
  }
  const marcados = ordenados.filter((c) => seleccion.has(c.id));
  const areasExistentes = [...new Set(contactos.map((c) => c.area?.trim()).filter((a): a is string => Boolean(a)))].sort(
    (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' })
  );

  function marcar(ids: string[], on: boolean) {
    const nueva = new Set(seleccion);
    for (const id of ids) {
      if (on) nueva.add(id);
      else nueva.delete(id);
    }
    setSeleccion(nueva);
  }

  /** Estado de la casilla de un grupo de contactos (todos, ninguno o parcial). */
  function estadoGrupo(lista: Contacto[]) {
    const n = lista.filter((c) => seleccion.has(c.id)).length;
    return { checked: lista.length > 0 && n === lista.length, indeterminate: n > 0 && n < lista.length };
  }

  function limpiarFiltros() {
    setBusqueda('');
    setFiltroPrioridad('todos');
    setFiltroPais('todos');
    setFiltroManager('todos');
    setFiltroEstado('todos');
  }

  const hayFiltrosActivos =
    busqueda !== '' ||
    filtroPrioridad !== 'todos' ||
    filtroPais !== 'todos' ||
    filtroManager !== 'todos' ||
    filtroEstado !== 'todos';

  const paisesUnicos = [...new Set(contactos.map(c => c.pais).filter(Boolean))];

  return (
    <div className={`p-4 sm:p-6 ${marcados.length > 0 ? 'pb-48' : ''}`}>
      <h2 className="text-lg font-medium text-mbc mb-1">Contactos</h2>
      <p className="text-sm text-tinta mb-6">Tu cartera completa</p>

      {/* Toolbar de filtros */}
      <div className="bg-white border border-ceramica-300 rounded-xl p-3 mb-4 grid grid-cols-2 items-center gap-2 md:flex md:flex-wrap">
        <input
          type="text"
          placeholder="🔍 Buscar por nombre o empresa..."
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="col-span-2 min-h-10 min-w-0 md:min-h-0 md:min-w-[220px] md:flex-1 px-3 py-1.5 border border-ceramica-300 rounded-md text-sm text-mbc focus:outline-none focus:ring-2"
        />

        <select
          value={filtroPrioridad}
          onChange={(e) => setFiltroPrioridad(e.target.value)}
          className="min-w-0 px-3 py-1.5 border border-ceramica-300 rounded-md text-sm text-mbc bg-white cursor-pointer"
        >
          <option value="todos">Prioridad: todas</option>
          <option value="P1">P1 · 30 días</option>
          <option value="P2">P2 · 60 días</option>
          <option value="P3">P3 · 75 días</option>
        </select>

        <select
          value={filtroPais}
          onChange={(e) => setFiltroPais(e.target.value)}
          className="min-w-0 px-3 py-1.5 border border-ceramica-300 rounded-md text-sm text-mbc bg-white cursor-pointer"
        >
          <option value="todos">País: todos</option>
          {paisesUnicos.map(p => (
            <option key={p} value={p!}>{p}</option>
          ))}
        </select>

        <select
          value={filtroManager}
          onChange={(e) => setFiltroManager(e.target.value)}
          className="col-span-2 min-w-0 px-3 py-1.5 border border-ceramica-300 rounded-md text-sm text-mbc bg-white cursor-pointer"
        >
          <option value="todos">Todos los managers</option>
          {Object.values(managers).map(m => (
            <option key={m.id} value={m.id}>{m.nombre}</option>
          ))}
        </select>

        {/* Semáforo como filtro rápido (lo enlaza el radar) */}
        <div className="tira col-span-2 -mx-3 items-center px-3 py-0.5 md:mx-0 md:flex-wrap md:gap-1 md:p-0">
          {([
            ['todos', 'Todos', '#0A3A6B'],
            ['rezagado', 'Rezagados', '#1F6FEB'],
            ['proximo', 'Próximos', '#E58413'],
            ['aldia', 'Al día', '#2E9E5B'],
            ['pausa', 'En pausa', '#0D8FA6'],
            ['revisar', `⚠ Revisar fechas · ${porRevisar}`, '#D64545'],
            ['archivados', `Archivados · ${archivados}`, '#7C8899'],
          ] as const).map(([valor, label, color]) => {
            if (valor === 'archivados' && archivados === 0 && filtroEstado !== 'archivados') return null;
            if (valor === 'revisar' && porRevisar === 0 && filtroEstado !== 'revisar') return null;
            const activo = filtroEstado === valor;
            return (
              <button
                key={valor}
                onClick={() => setFiltroEstado(valor)}
                className="chip transition-colors"
                style={{
                  backgroundColor: activo ? color : '#F3F6FA',
                  color: activo ? '#fff' : '#2B3440',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {hayFiltrosActivos && (
          <button
            onClick={limpiarFiltros}
            className="col-span-2 justify-self-start text-xs text-tinta hover:text-mbc underline px-2"
          >
            Limpiar filtros
          </button>
        )}

        <button
          onClick={() => setModalNuevoAbierto(true)}
          className="md:ml-auto text-xs px-3 py-1.5 text-white rounded-md font-medium hover:opacity-90"
          style={{ backgroundColor: '#0A3A6B' }}
        >
          + Nuevo contacto
        </button>

        <button
          onClick={() => setModalImportarAbierto(true)}
          className="text-xs px-3 py-1.5 border border-ceramica-300 rounded-md font-medium hover:bg-ceramica text-tinta"
        >
          📥 Importar
        </button>

        {CON_CRM && (
          <button
            onClick={() => setRevisandoDuplicados(true)}
            className="col-span-2 min-h-11 text-xs px-3 py-1.5 border border-ceramica-300 rounded-md font-medium hover:bg-ceramica text-tinta md:min-h-0"
          >
            Posibles duplicados{duplicados.estado ? ` · ${duplicados.pares.length}` : ''}
          </button>
        )}
      </div>

      {aviso && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-3 rounded-md px-4 py-2.5 text-sm"
          style={{ backgroundColor: '#E7F6EE', color: '#1E6B3C' }}
        >
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} className="text-xs underline" aria-label="Cerrar aviso">
            Cerrar
          </button>
        </div>
      )}

      {/* Tabla */}
      <div className="bg-white border border-ceramica-300 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-ceramica-300 text-sm font-medium text-mbc flex items-center justify-between gap-3">
          <span>
            Contactos comerciales <span className="text-arena font-normal">· {ordenados.length} {ordenados.length === 1 ? 'resultado' : 'resultados'}</span>
          </span>
          <label className="flex items-center gap-2 text-xs font-normal text-tinta cursor-pointer select-none">
            <input
              type="checkbox"
              checked={agruparCliente}
              onChange={(e) => setAgruparCliente(e.target.checked)}
            />
            Agrupar por cliente
          </label>
        </div>

        {ordenados.length === 0 ? (
          <div className="text-center py-12 text-tinta text-sm">
            {hayFiltrosActivos ? (
              <>
                <p>Ningún contacto coincide con los filtros.</p>
                <button
                  onClick={limpiarFiltros}
                  className="text-xs underline mt-2"
                  style={{ color: '#0A3A6B' }}
                >
                  Limpiar filtros
                </button>
              </>
            ) : (
              <p>No tienes contactos registrados todavía.</p>
            )}
          </div>
        ) : (
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead className="bg-ceramica">
                <tr className="text-left">
                  <th className="w-8 px-3 py-2">
                    <Casilla
                      {...estadoGrupo(ordenados)}
                      onChange={(on) => marcar(ordenados.map((c) => c.id), on)}
                      label="Marcar todos los contactos visibles"
                    />
                  </th>
                  <th className="px-3 py-2 text-xs font-medium text-tinta uppercase tracking-wide">Nombre</th>
                  <th className="px-3 py-2 text-xs font-medium text-tinta uppercase tracking-wide">Empresa</th>
                  <th className="px-3 py-2 text-xs font-medium text-tinta uppercase tracking-wide">País</th>
                  <th className="px-3 py-2 text-xs font-medium text-tinta uppercase tracking-wide text-center">Manager</th>
                  <th className="px-3 py-2 text-xs font-medium text-tinta uppercase tracking-wide">Cargo</th>
                  <th className="px-3 py-2 text-xs font-medium text-tinta uppercase tracking-wide">Prio</th>
                  <th className="px-3 py-2 text-xs font-medium text-tinta uppercase tracking-wide">Oportunidad</th>
                  <th className="px-3 py-2 text-xs font-medium text-tinta uppercase tracking-wide">Último</th>
                  <th className="px-3 py-2 text-xs font-medium text-tinta uppercase tracking-wide">Próximo</th>
                  <th className="px-3 py-2 text-xs font-medium text-tinta uppercase tracking-wide">Estado</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {enFilas.map((c, i, filas) => {
                  const cat = categoriaContacto(c);
                  const colors = ESTADOS[cat];
                  const mgr = managers[c.manager_id];
                  const empresa = c.empresa || 'Sin empresa';
                  const abreGrupo =
                    agruparCliente && (i === 0 || (filas[i - 1].empresa || 'Sin empresa') !== empresa);
                  const delCliente = agruparCliente
                    ? filas.filter((x) => (x.empresa || 'Sin empresa') === empresa)
                    : [];
                  const abreArea =
                    tieneSubgrupos(delCliente) && (abreGrupo || areaDe(filas[i - 1]) !== areaDe(c));

                  return (
                    <Fragment key={c.id}>
                    {abreGrupo && (
                      <tr className="bg-[#EAF2FE]">
                        <td colSpan={12} className="px-3 py-2 text-xs font-semibold text-mbc">
                          <span className="flex items-center gap-3">
                            <Casilla
                              {...estadoGrupo(delCliente)}
                              onChange={(on) => marcar(delCliente.map((x) => x.id), on)}
                              label={`Marcar los contactos de ${empresa}`}
                            />
                            <span>
                              {empresa}{' '}
                              <span className="font-normal text-arena">
                                · {delCliente.length} {delCliente.length === 1 ? 'contacto' : 'contactos'}
                              </span>
                            </span>
                          </span>
                        </td>
                      </tr>
                    )}
                    {abreArea && (
                      <tr className="border-t border-gray-100 bg-ceramica">
                        <td colSpan={12} className="py-1.5 pl-8 pr-3 text-xs font-medium text-mbc">
                          <span className="flex items-center gap-3">
                            <Casilla
                              {...estadoGrupo(delCliente.filter((x) => areaDe(x) === areaDe(c)))}
                              onChange={(on) =>
                                marcar(delCliente.filter((x) => areaDe(x) === areaDe(c)).map((x) => x.id), on)
                              }
                              label={`Marcar los contactos del área ${areaDe(c)} de ${empresa}`}
                            />
                            <span>
                              {areaDe(c)}{' '}
                              <span className="font-normal text-arena">
                                · {delCliente.filter((x) => areaDe(x) === areaDe(c)).length}
                              </span>
                            </span>
                          </span>
                        </td>
                      </tr>
                    )}
                    <tr
                      key={c.id}
                      className="border-t border-gray-100 hover:bg-ceramica"
                    >
                      <td className="px-3 py-3">
                        <Casilla
                          checked={seleccion.has(c.id)}
                          onChange={(on) => marcar([c.id], on)}
                          label={`Marcar a ${c.nombre}`}
                        />
                      </td>
                      <td
                        className="px-3 py-3 font-medium text-mbc cursor-pointer"
                        onClick={() => router.push(`/contactos/${c.id}`)}
                      >
                        <span className="flex items-center gap-1.5">
                          {c.nombre}
                          {(() => {
                            const d = diasHastaCumple(c.cumple);
                            if (d === null || d > 30) return null;
                            return (
                              <span
                                title={`Cumpleaños ${d === 0 ? 'hoy' : `en ${d} días`}`}
                                className="chip"
                                style={{
                                  backgroundColor: d <= 7 ? '#1F6FEB' : '#EAF2FE',
                                  color: d <= 7 ? '#fff' : '#A62222',
                                }}
                              >
                                🎂 {d === 0 ? 'hoy' : `${d}d`}
                              </span>
                            );
                          })()}
                        </span>
                      </td>
                      <td
                        className="px-3 py-3 text-tinta cursor-pointer"
                        onClick={() => router.push(`/contactos/${c.id}`)}
                      >
                        {c.empresa}
                      </td>
                      <td
                        className="px-3 py-3 text-tinta cursor-pointer"
                        onClick={() => router.push(`/contactos/${c.id}`)}
                      >
                        {c.pais || '—'}
                      </td>
                      <td
                        className="px-3 py-3 cursor-pointer text-center"
                        onClick={() => router.push(`/contactos/${c.id}`)}
                      >
                        {mgr && (
                          <div
                            className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-medium text-white mx-auto"
                            style={{ backgroundColor: '#0A3A6B' }}
                            title={mgr.nombre}
                          >
                            {mgr.iniciales}
                          </div>
                        )}
                      </td>
                      <td
                        className="px-3 py-3 text-tinta cursor-pointer"
                        onClick={() => router.push(`/contactos/${c.id}`)}
                      >
                        {c.cargo || '—'}
                      </td>
                      <td
                        className="px-3 py-3 cursor-pointer"
                        onClick={() => router.push(`/contactos/${c.id}`)}
                      >
                        <span className="text-xs px-2 py-1 rounded font-medium bg-ceramica text-tinta">
                          {c.prioridad}
                        </span>
                      </td>
                      <td
                        className="px-3 py-3 text-xs cursor-pointer"
                        onClick={() => router.push(`/contactos/${c.id}`)}
                      >
                        {c.oportunidad ? (
                          <span className="px-2 py-1 rounded font-medium" style={{ backgroundColor: '#E7F6EE', color: '#1E6B3C' }}>
                            {c.oportunidad.length > 18 ? c.oportunidad.slice(0, 18) + '…' : c.oportunidad}
                          </span>
                        ) : (
                          <span className="text-arena">—</span>
                        )}
                      </td>
                      <td
                        className="px-3 py-3 text-tinta text-xs cursor-pointer"
                        onClick={() => router.push(`/contactos/${c.id}`)}
                      >
                        {formatearCorto(c.last_touch)}
                      </td>
                      <td
                        className="px-3 py-3 text-tinta text-xs cursor-pointer"
                        onClick={() => router.push(`/contactos/${c.id}`)}
                      >
                        {c.estado === 'pausa' ? formatearCorto(c.pausa_hasta) : formatearCorto(c.next_touch)}
                        {problemaFecha(c) === 'lejana' && (
                          <span className="ml-1" style={{ color: '#9A5400' }} title="Más del doble de la cadencia de su prioridad">⚠</span>
                        )}
                      </td>
                      <td
                        className="px-3 py-3 cursor-pointer"
                        onClick={() => router.push(`/contactos/${c.id}`)}
                      >
                        <span className="text-xs px-2 py-1 rounded font-medium" style={{ backgroundColor: colors.bg, color: colors.text }}>
                          {colors.label}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex gap-2 justify-center">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setContactoSeleccionado(c);
                              setModalAccionAbierto(true);
                            }}
                            className="w-7 h-7 flex items-center justify-center rounded border hover:bg-[#EAF2FE]"
                            style={{ borderColor: '#0A3A6B', color: '#0A3A6B' }}
                            title="Registrar acción"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 5v14M5 12h14"/>
                            </svg>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setContactoSeleccionado(c);
                              setModalEditarAbierto(true);
                            }}
                            className="w-7 h-7 flex items-center justify-center rounded border hover:bg-[#EAF2FE]"
                            style={{ borderColor: '#0A3A6B', color: '#0A3A6B' }}
                            title="Editar contacto"
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* En móvil la tabla de 11 columnas es ilegible: se muestra como tarjetas */}
        {ordenados.length > 0 && (
          <div className="divide-y divide-ceramica md:hidden">
            {enFilas.map((c, i) => {
              const cat = categoriaContacto(c);
              const colors = ESTADOS[cat];
              const mgr = managers[c.manager_id];
              const dCumple = diasHastaCumple(c.cumple);
              const empresa = c.empresa || 'Sin empresa';
              const abreGrupo =
                agruparCliente && (i === 0 || (enFilas[i - 1].empresa || 'Sin empresa') !== empresa);
              const delCliente = agruparCliente
                ? enFilas.filter((x) => (x.empresa || 'Sin empresa') === empresa)
                : [];
              const delArea = delCliente.filter((x) => areaDe(x) === areaDe(c));
              const abreArea =
                tieneSubgrupos(delCliente) && (abreGrupo || areaDe(enFilas[i - 1]) !== areaDe(c));

              return (
                <Fragment key={c.id}>
                {/* Mismos encabezados de cliente y área que la tabla de escritorio */}
                {abreGrupo && (
                  <label className="flex min-h-10 items-center gap-3 bg-acento-100 px-4 py-2 text-xs font-semibold text-mbc">
                    <Casilla
                      {...estadoGrupo(delCliente)}
                      onChange={(on) => marcar(delCliente.map((x) => x.id), on)}
                      label={`Marcar los contactos de ${empresa}`}
                    />
                    <span className="min-w-0">
                      {empresa}{' '}
                      <span className="font-normal text-tinta/70">
                        · {delCliente.length} {delCliente.length === 1 ? 'contacto' : 'contactos'}
                      </span>
                    </span>
                  </label>
                )}
                {abreArea && (
                  <label className="flex min-h-10 items-center gap-3 bg-ceramica py-2 pl-8 pr-4 text-xs font-medium text-mbc">
                    <Casilla
                      {...estadoGrupo(delArea)}
                      onChange={(on) => marcar(delArea.map((x) => x.id), on)}
                      label={`Marcar los contactos del área ${areaDe(c)} de ${empresa}`}
                    />
                    <span className="min-w-0">
                      {areaDe(c)} <span className="font-normal text-tinta/70">· {delArea.length}</span>
                    </span>
                  </label>
                )}
                <div className="p-4">
                  <div className="flex items-start gap-3">
                    <label className="-m-2 flex h-10 w-10 shrink-0 items-center justify-center">
                      <Casilla
                        checked={seleccion.has(c.id)}
                        onChange={(on) => marcar([c.id], on)}
                        label={`Marcar a ${c.nombre}`}
                      />
                    </label>
                    <button
                      onClick={() => router.push(`/contactos/${c.id}`)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-sm font-semibold text-mbc">
                        {c.nombre}
                        {dCumple !== null && dCumple <= 30 && (
                          <span className="ml-1.5 text-xs">🎂</span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-tinta/70">
                        {c.empresa}
                        {c.cargo ? ` · ${c.cargo}` : ''}
                      </span>
                    </button>
                    {mgr && (
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                        style={{ backgroundColor: '#0A3A6B' }}
                        title={mgr.nombre}
                      >
                        {mgr.iniciales}
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded-full px-2 py-1 text-[11px] font-semibold"
                      style={{ backgroundColor: colors.bg, color: colors.text }}
                    >
                      {colors.label}
                    </span>
                    <span className="rounded-full bg-ceramica px-2 py-1 text-[11px] font-semibold text-tinta">
                      {c.prioridad}
                    </span>
                    <span className="rounded-full bg-ceramica px-2 py-1 text-[11px] text-tinta">
                      Próx. {c.estado === 'pausa' ? formatearCorto(c.pausa_hasta) : formatearCorto(c.next_touch)}
                    </span>
                    {problemaFecha(c) && (
                      <span className="rounded-full px-2 py-1 text-[11px] font-semibold" style={{ backgroundColor: '#FBEBEB', color: '#A62222' }}>
                        ⚠ {TEXTO_PROBLEMA[problemaFecha(c)!]}
                      </span>
                    )}
                  </div>

                  {c.oportunidad && (
                    <div className="mt-2 truncate text-xs text-tinta/70">
                      <span className="font-semibold text-mbc">En juego:</span> {c.oportunidad}
                    </div>
                  )}

                  {/* Objetivos táctiles de 40px, no de 28 como en la tabla */}
                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => {
                        setContactoSeleccionado(c);
                        setModalAccionAbierto(true);
                      }}
                      className="btn-primary flex-1 py-2.5 text-xs"
                    >
                      Registrar acción
                    </button>
                    <button
                      onClick={() => {
                        setContactoSeleccionado(c);
                        setModalEditarAbierto(true);
                      }}
                      className="btn-ghost px-4 py-2.5 text-xs"
                    >
                      Editar
                    </button>
                  </div>
                </div>
                </Fragment>
              );
            })}
          </div>
        )}
      </div>

      {marcados.length > 0 && (
        <BarraBloque
          seleccion={marcados}
          managerId={managerId}
          areas={areasExistentes}
          puedeDescartar={filtroEstado !== 'archivados'}
          onQuitar={() => setSeleccion(new Set())}
          onRecargar={async () => {
            if (managerId) await loadContactos(managerId, scope);
          }}
          onListo={(mensaje) => {
            setSeleccion(new Set());
            setAviso(mensaje);
          }}
        />
      )}

      {/* Modales */}
      {modalNuevoAbierto && managerId && (
        <ModalNuevoContacto
          managerId={managerId}
          onClose={() => setModalNuevoAbierto(false)}
          onSaved={() => loadContactos(managerId, scope)}
        />
      )}

      {modalAccionAbierto && contactoSeleccionado && managerId && (
        <ModalRegistrarAccion
          contactoId={contactoSeleccionado.id}
          contactoNombre={contactoSeleccionado.nombre}
          contactoCargo={contactoSeleccionado.cargo || ''}
          contactoEmpresa={contactoSeleccionado.empresa}
          contactoPrioridad={contactoSeleccionado.prioridad}
          contactoOportunidad={contactoSeleccionado.oportunidad || ''}
          autorId={managerId}
          autorNombre=""
          onClose={() => {
            setModalAccionAbierto(false);
            setContactoSeleccionado(null);
          }}
          onSaved={() => loadContactos(managerId, scope)}
        />
      )}

      {modalEditarAbierto && contactoSeleccionado && (
        <ModalEditarContacto
          isOpen={modalEditarAbierto}
          onClose={() => {
            setModalEditarAbierto(false);
            setContactoSeleccionado(null);
          }}
          contacto={{ id: contactoSeleccionado.id }}
          onSuccess={() => {
            if (managerId) loadContactos(managerId, scope);
          }}
        />
      )}

      {revisandoDuplicados && (
        <RevisionDuplicados
          duplicados={duplicados}
          managers={managers}
          onClose={() => setRevisandoDuplicados(false)}
          onCambio={() => {
            if (managerId) loadContactos(managerId, scope);
          }}
        />
      )}

      {modalImportarAbierto && (
        <ModalImportarContactos
          onClose={() => setModalImportarAbierto(false)}
          onSuccess={() => {
            if (managerId) loadContactos(managerId, scope);
          }}
        />
      )}
    </div>
  );
}