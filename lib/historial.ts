'use client';

/**
 * El botón Atrás del teléfono, sin sorpresas:
 *
 * - `useVista`: un filtro o modo de pantalla que se conserva al volver. Vive en
 *   la entrada del historial (history.state) y no en la URL, para no dejar
 *   nombres de contactos en las direcciones. Entrar por el menú empieza limpio.
 * - `useAtras`: mientras hay una capa abierta (formulario, modo enfoque), Atrás
 *   la atiende a ella en vez de cambiar de pantalla.
 *
 * Next guarda su árbol en history.state: siempre se copia el estado previo.
 */

import { useEffect, useRef, useState } from 'react';

type Estado = { vista?: Record<string, unknown>; capa?: boolean } | null;

const estado = () => window.history.state as Estado;

/** Lo último escrito: al cerrar una capa se vuelve a la entrada anterior, que tiene una copia vieja. */
let ultimaVista: Record<string, unknown> | undefined;

export function vistaGuardada(clave: string): unknown {
  return typeof window === 'undefined' ? undefined : estado()?.vista?.[clave];
}

/** Como useState, pero recuerda el valor al volver con Atrás. `clave`: 'pantalla.dato'. */
export function useVista<T>(clave: string, inicial: T) {
  const [valor, setValor] = useState<T>(() => (vistaGuardada(clave) as T | undefined) ?? inicial);
  const primera = useRef(true);

  useEffect(() => {
    // Al montar ya coincide con lo guardado (o es el valor inicial): nada que escribir
    if (primera.current) {
      primera.current = false;
      return;
    }
    const e = estado();
    ultimaVista = { ...e?.vista, [clave]: valor };
    window.history.replaceState({ ...e, vista: ultimaVista }, '');
  }, [clave, valor]);

  return [valor, setValor] as const;
}

/* ---------- Capas ---------- */

/** Capas abiertas, la última es la que se ve. Todas comparten una entrada del historial. */
const capas: { current: () => void }[] = [];
let retiroPropio = false;
/** Había capas abiertas ANTES de tocar Atrás; las recién montadas aún no cuentan. */
let atendidas = false;
let escuchando = false;

/** Con capas abiertas tiene que haber una entrada extra que Atrás pueda consumir; sin capas, no. */
function sincronizar() {
  const e = estado();
  atendidas = capas.length > 0;
  if (atendidas) {
    ultimaVista = e?.vista;
    if (!e?.capa) window.history.pushState({ ...e, capa: true }, '');
  } else if (e?.capa && !retiroPropio) {
    retiroPropio = true;
    window.history.back();
  }
}

function alVolver() {
  // Se vuelve desde otra pantalla (p. ej. Plantillas → modo enfoque). Next la
  // monta dentro de este mismo evento, así que su capa puede estar ya en la
  // lista: no hay que cerrarla, recién se está restaurando.
  if (!retiroPropio && !atendidas) return;
  window.history.replaceState({ ...estado(), vista: ultimaVista }, '');
  if (retiroPropio) {
    retiroPropio = false;
  } else {
    capas[capas.length - 1]?.current();
  }
  setTimeout(sincronizar);
}

export function useAtras(activa: boolean, alAtras: () => void) {
  const accion = useRef(alAtras);
  useEffect(() => {
    accion.current = alAtras;
  });

  useEffect(() => {
    if (!activa) return;
    if (!escuchando) {
      window.addEventListener('popstate', alVolver);
      escuchando = true;
    }
    capas.push(accion);
    // Diferido: al pasar de un formulario a otro se reutiliza la misma entrada
    setTimeout(sincronizar);
    return () => {
      capas.splice(capas.indexOf(accion), 1);
      setTimeout(sincronizar);
    };
  }, [activa]);
}

/* ---------- Volver ---------- */

let pantallas = 0;

/** La llama el marco de la app en cada cambio de pantalla. */
export const contarPantalla = () => void pantallas++;

/** true si hay una pantalla del Radar a la cual volver (no se llegó por un enlace directo). */
export const hayPantallaPrevia = () => pantallas > 1;
