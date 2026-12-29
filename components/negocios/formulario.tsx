'use client';

/** Campos y pie comunes de los formularios de propuesta y contrato. */

import { useId, useState } from 'react';
import { MODO_DEMO } from '@/lib/modoDemo';
import type { ContactoMin } from './comun';

export const CAMPO = 'field min-h-11 min-w-0';

export function Campo({ etiqueta, ancho, children }: { etiqueta: string; ancho?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block min-w-0 ${ancho ? 'sm:col-span-2' : ''}`}>
      <span className="mb-1 block text-xs font-medium text-tinta">{etiqueta}</span>
      {children}
    </label>
  );
}

const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nombreCompleto = (c: ContactoMin) => `${c.nombre} · ${c.empresa}`;
const MAXIMO = 30;

/** Lista de contactos con buscador, manejable con teclado (flechas, Enter, Escape). */
export function SelectorContacto({
  opciones,
  actual,
  onElegir,
}: {
  opciones: ContactoMin[];
  actual: ContactoMin | undefined;
  onElegir: (id: string) => void;
}) {
  const id = useId();
  const [busqueda, setBusqueda] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [marcado, setMarcado] = useState(0);

  const q = sinTildes(busqueda ?? '').trim();
  const coinciden = opciones
    .filter((c) => !q || sinTildes(nombreCompleto(c)).includes(q))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const visibles = coinciden.slice(0, MAXIMO);

  function elegir(c: ContactoMin) {
    onElegir(c.id);
    setBusqueda(null);
    setAbierto(false);
  }

  function mover(destino: number) {
    const i = Math.max(0, Math.min(visibles.length - 1, destino));
    setMarcado(i);
    document.getElementById(`${id}-${i}`)?.scrollIntoView({ block: 'nearest' });
  }

  function conTeclado(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!abierto) setAbierto(true);
      else mover(marcado + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter' && abierto) {
      // Enter elige de la lista; no envía el formulario
      e.preventDefault();
      if (visibles[marcado]) elegir(visibles[marcado]);
    } else if (e.key === 'Escape' && abierto) {
      e.preventDefault();
      setAbierto(false);
    }
  }

  return (
    <div className="min-w-0 sm:col-span-2">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-tinta">
        Contacto *
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={abierto}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={abierto && visibles[marcado] ? `${id}-${marcado}` : undefined}
        autoComplete="off"
        required
        placeholder="Escribe un nombre o una empresa"
        className={CAMPO}
        value={busqueda ?? (actual ? nombreCompleto(actual) : '')}
        onChange={(e) => {
          setBusqueda(e.target.value);
          setAbierto(true);
          setMarcado(0);
          onElegir('');
        }}
        onFocus={(e) => e.target.select()}
        onClick={() => setAbierto(true)}
        onBlur={() => setAbierto(false)}
        onKeyDown={conTeclado}
      />
      {/* preventDefault: sin eso, tocar la barra de la lista quitaría el foco y la cerraría */}
      {abierto && (
        <div className="mt-1 rounded-xl border border-ceramica-300 bg-white" onMouseDown={(e) => e.preventDefault()}>
          <ul id={`${id}-lista`} role="listbox" aria-label="Contactos" className="max-h-56 overflow-y-auto">
            {visibles.map((c, i) => (
              <li
                key={c.id}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === marcado}
                onClick={() => elegir(c)}
                className={`min-h-11 cursor-pointer break-words px-3 py-2.5 text-sm text-mbc ${i === marcado ? 'bg-acento-100 font-semibold' : ''}`}
              >
                {nombreCompleto(c)}
              </li>
            ))}
          </ul>
          <p className="px-3 py-2 text-xs text-arena" role="status">
            {coinciden.length === 0
              ? 'Ninguno de tus contactos coincide.'
              : coinciden.length > MAXIMO
                ? `Se muestran ${MAXIMO} de ${coinciden.length}. Escribe para acotar.`
                : `${coinciden.length} ${coinciden.length === 1 ? 'contacto' : 'contactos'}`}
          </p>
        </div>
      )}
    </div>
  );
}

export function ContactoFijo({ contacto }: { contacto: ContactoMin }) {
  return (
    <div className="mb-4 break-words rounded-md border border-ceramica-300 bg-ceramica px-3 py-2 text-sm">
      <span className="font-medium text-mbc">{contacto.nombre}</span>
      <span className="text-tinta"> · {contacto.empresa}</span>
    </div>
  );
}

export function ErrorFormulario({ mensaje }: { mensaje: string }) {
  return (
    <p role="alert" className="mt-4 rounded-md bg-rezagado-soft p-3 text-sm" style={{ color: '#A62222' }}>
      {mensaje}
    </p>
  );
}

export function Pie({ onClose, guardando, texto }: { onClose: () => void; guardando: boolean; texto: string }) {
  return (
    <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-ceramica-300 pt-4">
      {MODO_DEMO && <p className="mr-auto self-center text-xs text-arena">Modo demo: no se guarda.</p>}
      <button type="button" onClick={onClose} className="btn-ghost min-h-11 px-4 text-sm">
        Cancelar
      </button>
      <button type="submit" disabled={guardando} className="btn-primary min-h-11 px-4 text-sm disabled:opacity-50">
        {guardando ? 'Guardando…' : texto}
      </button>
    </div>
  );
}
