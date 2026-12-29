'use client';

/**
 * Conversaciones recientes de Outlook con tus contactos (solo lectura).
 * Nunca lee el correo sola: únicamente al tocar "Buscar conversaciones".
 */

import { useEffect, useRef, useState } from 'react';
import { Card, Chip, cx } from '@/components/ui/kit';
import { useVista } from '@/lib/historial';
import { MODO_DEMO } from '@/lib/modoDemo';
import type { Contacto } from '@/components/dashboard/DashboardView';
import type { Conversacion, Situacion } from '@/lib/servidor/correo/coincidencias';

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
const HOSTS_OUTLOOK = ['outlook.office.com', 'outlook.office365.com', 'outlook.live.com'];
const BOTON = 'min-h-10 px-4 py-2 text-sm';

const SITUACIONES: Record<Situacion, { texto: string; color: 'rezagado' | 'proximo' | 'aldia' }> = {
  te_toca_responder: { texto: 'Te toca responder', color: 'rezagado' },
  esperas_respuesta: { texto: 'Esperas respuesta', color: 'proximo' },
  al_dia: { texto: 'Al día', color: 'aldia' },
};

/** Lo que dice la pantalla al volver de Microsoft (?correo=…). */
const AVISOS: Record<string, string> = {
  conectado: 'Tu correo quedó conectado.',
  cancelado: 'No se conectó: cancelaste el inicio de sesión.',
  vencido: 'No se conectó: pasó demasiado tiempo. Inténtalo de nuevo.',
  usuario: 'No se conectó: iniciaste el proceso con otro usuario del CRM.',
  permiso: 'No se conectó: Microsoft no autorizó la lectura de tu correo. Consulta con TI.',
  sin_configurar: 'Falta que TI apruebe la conexión con Outlook.',
};
const AVISO_GENERICO = 'No se pudo conectar tu correo. Inténtalo de nuevo y, si se repite, avisa a TI.';

type Estado = { configurado: boolean; conectado: boolean; buzon: string | null };

function enlaceSeguro(enlace: string): string | null {
  try {
    const u = new URL(enlace);
    return u.protocol === 'https:' && HOSTS_OUTLOOK.includes(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

/** Datos ficticios para el modo demo: no se llama al servidor. */
function ejemplos(contactos: Contacto[]): Conversacion[] {
  const muestras: Array<[Situacion, string, string, number]> = [
    ['te_toca_responder', 'Consulta sobre el alcance', 'Hola, ¿nos puedes confirmar si el alcance incluye la segunda sede?', 1],
    ['esperas_respuesta', 'Propuesta enviada', 'Te comparto la propuesta para que la revises con tu equipo.', 5],
    ['al_dia', 'Gracias por la reunión', 'Quedamos en retomar la conversación el próximo mes.', 2],
  ];
  return contactos.slice(0, muestras.length).map((c, i) => {
    const [situacion, asunto, extracto, dias] = muestras[i];
    return {
      id: `demo-${c.id}`,
      contacto: { id: c.id, nombre: c.nombre, empresa: c.empresa },
      asunto,
      fecha: new Date(Date.now() - dias * 86400000).toISOString(),
      extracto,
      enlace: 'https://outlook.office.com/mail/',
      situacion,
    };
  });
}

export default function TarjetaCorreo({
  contactos,
  onRegistrarAccion,
}: {
  /** Contactos en pantalla: se usan para abrir el registro y, en demo, para los ejemplos. */
  contactos: Contacto[];
  onRegistrarAccion: (c: Contacto) => void;
}) {
  const [abierta, setAbierta] = useVista('correo.abierta', true);
  const [estado, setEstado] = useState<Estado | null>(
    MODO_DEMO ? { configurado: true, conectado: false, buzon: null } : null
  );
  const [hilos, setHilos] = useState<Conversacion[] | null>(null);
  const [truncado, setTruncado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [codigo] = useState(() =>
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('correo')
  );
  const marco = useRef<HTMLElement>(null);

  // El aviso se muestra una vez: se limpia la dirección y se baja hasta la tarjeta
  useEffect(() => {
    if (!codigo) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    marco.current?.scrollIntoView({ block: 'nearest' });
  }, [codigo]);

  async function revisarEstado() {
    try {
      const r = await fetch(`${BASE}/api/correo/estado`, { cache: 'no-store' });
      if (!r.ok) throw new Error();
      setEstado((await r.json()) as Estado);
      setError(null);
    } catch {
      setError('No pudimos revisar tu conexión de correo.');
    }
  }

  // Solo pregunta si hay conexión; no lee correos
  useEffect(() => {
    if (MODO_DEMO) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void revisarEstado();
  }, []);

  async function buscar() {
    setError(null);
    if (MODO_DEMO) {
      setHilos(ejemplos(contactos));
      return;
    }
    setOcupado(true);
    try {
      const r = await fetch(`${BASE}/api/correo/conversaciones`, { cache: 'no-store' });
      const j = (await r.json()) as {
        conversaciones: Conversacion[];
        truncado: boolean;
        error?: string;
        reconectar?: boolean;
      };
      if (!r.ok) {
        setError(j.error ?? 'No pudimos leer tu correo.');
        if (j.reconectar) {
          setHilos(null);
          setEstado({ configurado: true, conectado: false, buzon: null });
        }
        return;
      }
      setHilos(j.conversaciones);
      setTruncado(j.truncado);
    } catch {
      setError('Sin conexión con el servidor. Revisa tu internet y reintenta.');
    } finally {
      setOcupado(false);
    }
  }

  async function desconectar() {
    setError(null);
    setOcupado(true);
    try {
      if (!MODO_DEMO) {
        const r = await fetch(`${BASE}/api/correo/desconectar`, { method: 'POST' });
        if (!r.ok) throw new Error();
      }
      setEstado({ configurado: true, conectado: false, buzon: null });
      setHilos(null);
      setConfirmar(false);
    } catch {
      setError('No pudimos desconectar tu correo. Inténtalo de nuevo.');
    } finally {
      setOcupado(false);
    }
  }

  function conectar() {
    if (MODO_DEMO) setEstado({ configurado: true, conectado: true, buzon: 'demo@ejemplo.com' });
    // Es una ruta del servidor que redirige a Microsoft, no una pantalla de Next
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    else window.location.assign(`${BASE}/api/correo/conectar`);
  }

  // "Conectado" solo si sigue conectado: un aviso viejo no debe contradecir la tarjeta
  const aviso = codigo && (codigo !== 'conectado' || estado?.conectado) ? (AVISOS[codigo] ?? AVISO_GENERICO) : null;

  return (
    <section ref={marco} className="mt-6" aria-label="Correos con tus contactos">
      <Card className="p-4">
        <button
          type="button"
          onClick={() => setAbierta((v) => !v)}
          aria-expanded={abierta}
          className="flex min-h-10 w-full items-center gap-2 text-left text-sm font-semibold text-mbc"
        >
          <span aria-hidden="true">{abierta ? '▾' : '▸'}</span>
          Correos con tus contactos
        </button>

        {abierta && (
          <div className="mt-3 space-y-3 text-sm text-tinta">
            {aviso && (
              <p role="status" className="rounded-lg bg-acento-100 px-3 py-2 text-mbc">
                {aviso}
              </p>
            )}
            {error && (
              <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg px-3 py-2" style={{ backgroundColor: '#FBEBEB', color: '#A62222' }}>
                <span>{error}</span>
                {!estado && (
                  <button type="button" onClick={() => void revisarEstado()} className={cx('btn-ghost', BOTON)}>
                    Reintentar
                  </button>
                )}
              </div>
            )}
            {!estado && !error && <p role="status">Revisando tu conexión…</p>}

            {estado && !estado.configurado && (
              <>
                <p>Falta que TI apruebe la conexión con Outlook.</p>
                <button type="button" disabled className={cx('btn-primary disabled:opacity-50', BOTON)}>
                  Conectar mi correo
                </button>
              </>
            )}

            {estado?.configurado && !estado.conectado && (
              <>
                <p>Solo lectura: no guardamos tus correos y puedes desconectar cuando quieras.</p>
                <button type="button" onClick={conectar} className={cx('btn-primary', BOTON)}>
                  Conectar mi correo
                </button>
              </>
            )}

            {estado?.conectado && (
              <>
                <p className="break-all">
                  Buzón conectado: <span className="font-semibold text-mbc">{estado.buzon}</span>
                  {MODO_DEMO && ' · datos de ejemplo'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void buscar()} disabled={ocupado} className={cx('btn-primary disabled:opacity-50', BOTON)}>
                    Buscar conversaciones
                  </button>
                  {!confirmar && (
                    <button type="button" onClick={() => setConfirmar(true)} disabled={ocupado} className={cx('btn-ghost', BOTON)}>
                      Desconectar
                    </button>
                  )}
                </div>
                {confirmar && (
                  <div role="alertdialog" aria-label="Desconectar correo" className="flex flex-wrap items-center gap-2 rounded-lg bg-ceramica px-3 py-2">
                    <span className="w-full">¿Desconectar tu correo del CRM?</span>
                    <button type="button" onClick={() => setConfirmar(false)} className={cx('btn-ghost', BOTON)}>
                      Cancelar
                    </button>
                    <button type="button" onClick={() => void desconectar()} disabled={ocupado} className={cx('btn-primary', BOTON)} style={{ backgroundColor: '#A62222' }}>
                      Sí, desconectar
                    </button>
                  </div>
                )}
                {ocupado && <p role="status">Un momento…</p>}
              </>
            )}

            {estado?.conectado && hilos && !ocupado && (
              <>
                {truncado && (
                  <p className="rounded-lg px-3 py-2" style={{ backgroundColor: '#FDF0E1', color: '#9A5400' }}>
                    Hay demasiados correos: se muestran solo los más recientes.
                  </p>
                )}
                {hilos.length === 0 ? (
                  <p>No encontramos conversaciones de los últimos 14 días con tus contactos.</p>
                ) : (
                  <ul className="divide-y divide-ceramica">
                    {hilos.map((h) => {
                      const contacto = contactos.find((c) => c.id === h.contacto.id);
                      const enlace = enlaceSeguro(h.enlace);
                      return (
                        <li key={h.id} className="space-y-1.5 py-3 break-words">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-mbc">
                              {h.contacto.nombre}
                              {h.contacto.empresa && <span className="font-normal text-tinta"> · {h.contacto.empresa}</span>}
                            </span>
                            <Chip color={SITUACIONES[h.situacion].color}>{SITUACIONES[h.situacion].texto}</Chip>
                          </div>
                          <p className="font-medium">{h.asunto}</p>
                          <p className="text-xs">
                            {new Date(h.fecha).toLocaleDateString('es', { day: '2-digit', month: 'short' })}
                            {h.extracto && ` · ${h.extracto}`}
                          </p>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {contacto && (
                              <button type="button" onClick={() => onRegistrarAccion(contacto)} className={cx('btn-primary', BOTON)}>
                                Registrar acción
                              </button>
                            )}
                            {enlace && (
                              <a href={enlace} target="_blank" rel="noopener noreferrer" className={cx('btn-ghost inline-flex items-center', BOTON)}>
                                Abrir en Outlook
                              </a>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
