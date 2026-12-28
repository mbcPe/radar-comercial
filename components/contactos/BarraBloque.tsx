'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase';
import { formatearFecha, hoyISO, leerFecha, PRIORIDADES } from '@/lib/cartera';
import { repartirPorSemanas, resumenReparto } from '@/lib/reparto';

export type ContactoBloque = {
  id: string;
  nombre: string;
  empresa: string;
  prioridad: string;
  next_touch: string | null;
  manager_id: string;
};

type Accion = 'prioridad' | 'area' | 'fecha' | 'repartir' | 'descartar';

/** D1 admite 100 parámetros por consulta: 50 ids + los valores del cambio caben de sobra. */
const LOTE = 50;

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const contactos = (n: number) => plural(n, 'contacto', 'contactos');

/** Casilla con estado indeterminado (selección parcial de un grupo). */
export function Casilla({
  checked,
  indeterminate = false,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (marcado: boolean) => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate && !checked;
  }, [indeterminate, checked]);
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      aria-label={label}
      className="h-4 w-4 cursor-pointer align-middle"
    />
  );
}

export default function BarraBloque({
  seleccion,
  managerId,
  areas,
  puedeDescartar,
  onQuitar,
  onRecargar,
  onListo,
}: {
  seleccion: ContactoBloque[];
  managerId: string | null;
  areas: string[];
  puedeDescartar: boolean;
  onQuitar: () => void;
  onRecargar: () => Promise<void>;
  onListo: (mensaje: string) => void;
}) {
  const supabase = createClient();
  /** En celular los controles arrancan plegados: abiertos tapan la lista que se está marcando. */
  const [desplegada, setDesplegada] = useState(false);
  const [prioridad, setPrioridad] = useState<string>(PRIORIDADES[0].value);
  const [area, setArea] = useState('');
  const [fecha, setFecha] = useState('');
  const [porSemana, setPorSemana] = useState('15');
  const [soloSinFecha, setSoloSinFecha] = useState(true);
  const [pendiente, setPendiente] = useState<Accion | null>(null);
  const [aplicando, setAplicando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);

  const n = seleccion.length;
  const claveSeleccion = seleccion.map((c) => c.id).sort().join();
  const hoy = hoyISO();
  const deOtros = seleccion.filter((c) => c.manager_id !== managerId).length;
  const conFecha = seleccion.filter((c) => c.next_touch).length;

  const tope = Number(porSemana);
  const topeValido = Number.isInteger(tope) && tope >= 1 && tope <= 100;
  const fechaValida = Boolean(fecha) && Boolean(leerFecha(fecha)) && fecha >= hoy;
  const areaLimpia = area.trim();

  // Contactos a los que realmente se aplica el reparto
  const aRepartir = useMemo(
    () => (soloSinFecha ? seleccion.filter((c) => !c.next_touch) : seleccion),
    [seleccion, soloSinFecha]
  );
  const reparto = useMemo(
    () => (pendiente === 'repartir' && topeValido ? repartirPorSemanas(aRepartir, tope, hoy) : []),
    [pendiente, topeValido, aRepartir, tope, hoy]
  );
  const resumen = resumenReparto(reparto);

  // Si cambia la selección mientras se espera la confirmación, se cancela: el número ya no sería el que se leyó
  useEffect(() => {
    if (!aplicando) setPendiente(null);
  }, [claveSeleccion]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (pendiente) cancelarRef.current?.focus();
  }, [pendiente]);

  function pedir(a: Accion) {
    setError(null);
    if (a === 'area' && !areaLimpia) return setError('Escribe el área que quieres asignar.');
    if (a === 'fecha' && !fechaValida) return setError(`Elige una fecha desde hoy (${formatearFecha(hoy)}) en adelante.`);
    if (a === 'repartir' && !topeValido) return setError('Indica entre 1 y 100 contactos por semana.');
    setPendiente(a);
  }

  /** Escribe en lotes de 50 ids por valor igual; se detiene en el primer fallo y dice cuántos alcanzó. */
  async function escribir(grupos: { ids: string[]; cambios: Record<string, string | boolean> }[]) {
    let aplicados = 0;
    for (const g of grupos) {
      for (let i = 0; i < g.ids.length; i += LOTE) {
        const ids = g.ids.slice(i, i + LOTE);
        const r = await supabase.from('contactos').update(g.cambios).in('id', ids).select('id');
        if (r.error) return { aplicados, error: r.error.message };
        // El shim devuelve las filas actualizadas (RETURNING): si faltan, el servidor no las tocó
        const actualizados = Array.isArray(r.data) ? (r.data as unknown[]).length : 0;
        aplicados += actualizados;
        if (actualizados < ids.length) {
          return {
            aplicados,
            error: `El servidor actualizó ${actualizados} de ${ids.length} contactos en este lote.`,
          };
        }
      }
    }
    return { aplicados, error: null as string | null };
  }

  async function confirmar() {
    if (!pendiente) return;
    const ids = seleccion.map((c) => c.id);
    let grupos: { ids: string[]; cambios: Record<string, string | boolean> }[] = [];

    if (pendiente === 'prioridad') grupos = [{ ids, cambios: { prioridad } }];
    else if (pendiente === 'area') grupos = [{ ids, cambios: { area: areaLimpia } }];
    else if (pendiente === 'fecha') grupos = [{ ids, cambios: { next_touch: fecha } }];
    else if (pendiente === 'descartar') {
      grupos = [{ ids, cambios: { archivado: true, archivado_en: new Date().toISOString() } }];
    } else {
      const porFecha = new Map<string, string[]>();
      for (const a of reparto) porFecha.set(a.fecha, [...(porFecha.get(a.fecha) ?? []), a.id]);
      grupos = [...porFecha].map(([f, lista]) => ({ ids: lista, cambios: { next_touch: f } }));
    }

    setAplicando(true);
    setError(null);
    const { aplicados, error: err } = await escribir(grupos);
    await onRecargar();
    setAplicando(false);
    setPendiente(null);
    if (err) {
      setError(`Se aplicaron ${aplicados} de ${n}. Error: ${err}`);
      return;
    }
    onListo(`Listo: ${plural(aplicados, 'contacto actualizado', 'contactos actualizados')}`);
  }

  const entrada = 'px-2 py-1.5 border border-ceramica-300 rounded-md text-sm text-mbc bg-white';
  const boton = 'text-xs px-3 py-1.5 border border-ceramica-300 rounded-md font-medium text-mbc hover:bg-ceramica disabled:opacity-50';

  const sufijoOtros = deOtros > 0 ? ` (incluye ${deOtros} de ${deOtros === 1 ? 'otro manager' : 'otros managers'})` : '';

  let texto = '';
  let confirmarDeshabilitado = false;
  let rojo = false;
  if (pendiente === 'prioridad') texto = `Vas a cambiar la prioridad a ${prioridad} en ${contactos(n)}${sufijoOtros}.`;
  if (pendiente === 'area') texto = `Vas a asignar el área "${areaLimpia}" a ${contactos(n)}${sufijoOtros}.`;
  if (pendiente === 'fecha') {
    texto = `Vas a fijar la próxima fecha al ${formatearFecha(fecha)} en ${contactos(n)}${sufijoOtros}.`;
    if (conFecha > 0) texto += ` ${conFecha} ya ${conFecha === 1 ? 'tiene' : 'tienen'} fecha y se reemplazará.`;
  }
  if (pendiente === 'descartar') {
    rojo = true;
    texto = `Vas a descartar ${contactos(n)}${sufijoOtros}. Quedan archivados, no se borran.`;
  }
  if (pendiente === 'repartir') {
    if (aRepartir.length === 0) {
      texto = 'Ninguno de los seleccionados está sin fecha. Desmarca "Solo los que no tienen fecha" para repartir a todos.';
      confirmarDeshabilitado = true;
    } else {
      texto = `${contactos(aRepartir.length)} en ${plural(resumen.semanas, 'semana', 'semanas')}, hasta el ${formatearFecha(resumen.ultima)} (máximo ${tope} por semana, solo días hábiles).`;
      const otrosEnReparto = aRepartir.filter((c) => c.manager_id !== managerId).length;
      if (otrosEnReparto > 0) {
        texto += ` Incluye ${otrosEnReparto} de ${otrosEnReparto === 1 ? 'otro manager' : 'otros managers'}.`;
      }
      if (!soloSinFecha && conFecha > 0) {
        texto += ` Atención: ${conFecha} ya ${conFecha === 1 ? 'tiene' : 'tienen'} fecha y se reemplazará.`;
      }
    }
  }

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 max-h-[70vh] overflow-y-auto border-t border-ceramica-300 bg-white px-4 py-3 shadow-[0_-4px_16px_rgba(10,58,107,0.12)]"
      role="region"
      aria-label="Acciones en bloque"
    >
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-end gap-x-5 gap-y-3">
        <div className="flex w-full items-center gap-3 md:w-auto">
          <span className="text-sm font-semibold text-mbc" aria-live="polite">
            {plural(n, 'seleccionado', 'seleccionados')}
          </span>
          <button onClick={onQuitar} disabled={aplicando} className="text-xs text-tinta underline hover:text-mbc">
            Quitar selección
          </button>
          <button
            onClick={() => setDesplegada((v) => !v)}
            aria-expanded={desplegada}
            aria-controls="acciones-bloque"
            className="btn-primary ml-auto px-4 text-xs md:hidden"
          >
            {desplegada ? '▾ Ocultar' : '▴ Acciones'}
          </button>
        </div>

        {/* md:contents: en escritorio el contenedor no existe para el diseño, todo sigue en línea */}
        <div
          id="acciones-bloque"
          className={`${desplegada ? 'flex' : 'hidden'} w-full flex-wrap items-end gap-x-5 gap-y-3 md:contents`}
        >

        <div className="flex items-end gap-1.5">
          <label className="text-xs text-tinta">
            Prioridad
            <select value={prioridad} onChange={(e) => setPrioridad(e.target.value)} className={`${entrada} mt-0.5 block`}>
              {PRIORIDADES.map((p) => (
                <option key={p.value} value={p.value}>{p.value}</option>
              ))}
            </select>
          </label>
          <button onClick={() => pedir('prioridad')} disabled={aplicando} className={boton}>Aplicar</button>
        </div>

        <div className="flex items-end gap-1.5">
          <label className="text-xs text-tinta">
            Área
            <input
              list="areas-bloque"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Escribe o elige"
              className={`${entrada} mt-0.5 block w-40`}
            />
          </label>
          <datalist id="areas-bloque">
            {areas.map((a) => <option key={a} value={a} />)}
          </datalist>
          <button onClick={() => pedir('area')} disabled={aplicando} className={boton}>Aplicar</button>
        </div>

        <div className="flex items-end gap-1.5">
          <label className="text-xs text-tinta">
            Próxima fecha
            <input
              type="date"
              min={hoy}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className={`${entrada} mt-0.5 block`}
            />
          </label>
          <button onClick={() => pedir('fecha')} disabled={aplicando} className={boton}>Aplicar</button>
        </div>

        <div className="flex items-end gap-1.5">
          <label className="text-xs text-tinta">
            Contactos por semana
            <input
              type="number"
              min={1}
              max={100}
              value={porSemana}
              onChange={(e) => setPorSemana(e.target.value)}
              className={`${entrada} mt-0.5 block w-24`}
            />
          </label>
          <button onClick={() => pedir('repartir')} disabled={aplicando} className={boton}>Repartir por semanas</button>
        </div>

        {puedeDescartar && (
          <button
            onClick={() => pedir('descartar')}
            disabled={aplicando}
            className="ml-auto rounded-md px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: '#D64545' }}
          >
            Descartar
          </button>
        )}
        </div>
      </div>

      {pendiente && (
        <div
          role="alert"
          className="mx-auto mt-3 max-w-[1180px] rounded-md border px-3 py-2.5 text-sm"
          style={{ borderColor: rojo ? '#D64545' : '#D6DEE8', backgroundColor: rojo ? '#FBEBEB' : '#F3F6FA' }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !aplicando) setPendiente(null);
          }}
        >
          <p className="text-mbc">{texto}</p>
          {pendiente === 'repartir' && (
            <label className="mt-2 flex items-center gap-2 text-xs text-tinta">
              <input type="checkbox" checked={soloSinFecha} onChange={(e) => setSoloSinFecha(e.target.checked)} />
              Solo los que no tienen fecha
              {soloSinFecha && conFecha > 0 && (
                <span className="text-arena">
                  ({plural(conFecha, 'contacto con fecha queda', 'contactos con fecha quedan')} fuera)
                </span>
              )}
            </label>
          )}
          <div className="mt-2 flex gap-2">
            <button
              onClick={confirmar}
              disabled={aplicando || confirmarDeshabilitado}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: rojo ? '#D64545' : '#0A3A6B' }}
            >
              {aplicando ? 'Aplicando…' : 'Confirmar'}
            </button>
            <button ref={cancelarRef} onClick={() => setPendiente(null)} disabled={aplicando} className={boton}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mx-auto mt-3 max-w-[1180px] rounded-md px-3 py-2 text-sm text-white" style={{ backgroundColor: '#D64545' }}>
          {error}
        </p>
      )}
    </div>
  );
}
