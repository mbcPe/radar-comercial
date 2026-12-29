'use client';

/**
 * Portada de la herramienta: lo accionable de la semana, agrupado por cliente.
 *
 * No es un informe. Responde tres cosas en un vistazo: a quién toca contactar,
 * de qué cuenta es y con qué excusa (la temática), y deja registrar el contacto
 * sin salir de la pantalla.
 */

import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Contacto, Manager } from '@/components/dashboard/DashboardView';
import AccionesContacto from '@/components/contactos/AccionesContacto';
import TarjetaAlertas from '@/components/negocios/TarjetaAlertas';
import { Avatar, Card, EmptyState, PageHeader, Progress, cx } from '@/components/ui/kit';
import { diasHasta, diasHastaCumple } from '@/lib/cartera';
import { temaSugerido, type UltimaActividad } from '@/lib/tema';
import { useAtras, useVista } from '@/lib/historial';
import { areaDe, compararArea, tieneSubgrupos } from '@/lib/areas';

const MEDIOS = [
  'Llamada',
  'Email',
  'WhatsApp',
  'Reunión virtual',
  'Reunión presencial',
  'Mensaje LinkedIn',
] as const;

/* ---------- Temáticas: la excusa concreta para escribir ---------- */

type Tematica = {
  id: string;
  etiqueta: string;
  icono: string;
  /** Color de texto sobre `soft` y de fondo con texto blanco: contraste 4.5 o más. */
  color: string;
  soft: string;
  /** Situación de la plantilla que corresponde en /plantillas */
  plantilla: string;
};

const TEMATICAS: Record<string, Tematica> = {
  cumple: { id: 'cumple', etiqueta: 'Cumpleaños', icono: '🎂', color: '#A62222', soft: '#FBEBEB', plantilla: 'cumpleanios' },
  propuesta: { id: 'propuesta', etiqueta: 'Propuesta en juego', icono: '📄', color: '#1558C0', soft: '#EAF2FE', plantilla: 'seguimiento-propuesta' },
  reactivar: { id: 'reactivar', etiqueta: 'Relación enfriada', icono: '🧊', color: '#9A5400', soft: '#FDF0E1', plantilla: 'reactivacion' },
  sondeo: { id: 'sondeo', etiqueta: 'Sondear oportunidad', icono: '🔎', color: '#0A6C7E', soft: '#E2F4F8', plantilla: 'sondeo-oportunidad' },
  mantener: { id: 'mantener', etiqueta: 'Mantener contacto', icono: '🤝', color: '#0A3A6B', soft: '#E6EDF6', plantilla: 'aporte-valor' },
};

/** Por qué toca escribirle a esta persona, en orden de prioridad. */
function tematicaDe(c: Contacto): Tematica {
  const cumple = diasHastaCumple(c.cumple);
  if (cumple !== null && cumple <= 7) return TEMATICAS.cumple;
  if (c.oportunidad) return TEMATICAS.propuesta;
  const d = diasHasta(c.next_touch);
  if (d !== null && d < -30) return TEMATICAS.reactivar;
  if (c.prioridad === 'P1') return TEMATICAS.sondeo;
  return TEMATICAS.mantener;
}

function textoPlazo(dias: number | null): string {
  if (dias === null) return 'sin fecha · ponle una';
  if (dias < 0) return `vencido hace ${Math.abs(dias)} d`;
  if (dias === 0) return 'vence hoy';
  if (dias === 1) return 'vence mañana';
  return `en ${dias} días`;
}

/** Vencido o por vencer hasta el domingo; los que no tienen fecha válida también entran. */
function entraEnLaSemana(c: Contacto, hastaDomingo: number): boolean {
  if (c.estado === 'pausa') return false;
  const d = diasHasta(c.next_touch);
  return d === null || d <= hastaDomingo;
}

/** Con contacto registrado entre el lunes y hoy. */
function tocadoEstaSemana(c: Contacto, hastaDomingo: number): boolean {
  const d = diasHasta(c.last_touch);
  return d !== null && d <= 0 && d >= hastaDomingo - 6;
}

export default function AgendaView({
  contactos,
  managers,
  onMarcarContactado,
  onRegistrarAccion,
  onPosponer,
  onDescartar,
  onAgregarTelefono,
  ultimas = {},
  pie,
}: {
  contactos: Contacto[];
  /** Última actividad por contacto_id, para el tema sugerido. */
  ultimas?: Record<string, UltimaActividad>;
  /** Lo que va debajo de la lista (no aparece en modo enfoque). */
  pie?: React.ReactNode;
  managers: Record<string, Manager>;
  /** Registro rápido, sin detalle. */
  onMarcarContactado?: (c: Contacto, medio: string) => Promise<void>;
  /** Abre el registro con detalle; `medio` llega preseleccionado si ya se eligió. */
  onRegistrarAccion?: (c: Contacto, medio?: string) => void;
  /** Mueve el próximo contacto N días sin registrar actividad. */
  onPosponer?: (c: Contacto, dias: number) => Promise<void>;
  /** Saca al contacto de la agenda (lo archiva, conserva su historial). */
  onDescartar?: (c: Contacto) => Promise<void>;
  /** Abre la edición del contacto para completar su teléfono. */
  onAgregarTelefono?: (c: Contacto) => void;
}) {
  const [medioAbierto, setMedioAbierto] = useState<string | null>(null);
  const [guardando, setGuardando] = useState<string | null>(null);
  const [hechos, setHechos] = useState<string[]>([]);
  const [temaElegido, setFiltroTema] = useVista<string>('agenda.tema', 'todas');
  /** 'lista' = todo a la vista; 'enfoque' = una tarjeta a la vez. */
  const [modo, setModo] = useVista<'lista' | 'enfoque'>('agenda.modo', 'lista');
  const [saltados, setSaltados] = useVista<string[]>('agenda.saltados', []);
  /** Contactos con los que arrancó el enfoque: al registrar salen de la lista, no de la cuenta. */
  const [colaEnfoque, setColaEnfoque] = useVista<string[]>('agenda.cola', []);
  // Atrás sale del enfoque en vez de cambiar de pantalla
  useAtras(modo === 'enfoque', () => setModo('lista'));
  /** true = el medio registra al instante; false = abre el registro con detalle. */
  const [rapido, setRapido] = useState(false);
  /** Contacto con el descarte pendiente de confirmar (sin ventanas emergentes). */
  const [porDescartar, setPorDescartar] = useState<string | null>(null);
  /** Vista minimizada: solo los números de cada cliente. */
  const [minimizada, setMinimizada] = useVista('agenda.minimizada', false);
  /** Clientes abiertos o cerrados a mano, al revés de lo que dicta `minimizada`. */
  const [alternadas, setAlternadas] = useVista<string[]>('agenda.alternadas', []);

  async function descartar(c: Contacto) {
    if (!onDescartar) return;
    setGuardando(c.id);
    try {
      await onDescartar(c);
      setSaltados((p) => [...p, c.id]);
    } finally {
      setGuardando(null);
      setPorDescartar(null);
    }
  }

  /** Elegir el medio abre el detalle (pedido de los usuarios) salvo en modo rápido. */
  function elegirMedio(c: Contacto, medio: string) {
    if (onRegistrarAccion && !rapido) {
      setMedioAbierto(null);
      onRegistrarAccion(c, medio);
      return;
    }
    void confirmar(c, medio);
  }

  async function confirmar(c: Contacto, medio: string) {
    if (!onMarcarContactado) return;
    setGuardando(c.id);
    try {
      await onMarcarContactado(c, medio);
      setHechos((prev) => [...prev, c.id]);
    } finally {
      setGuardando(null);
      setMedioAbierto(null);
    }
  }

  // Conteo por temática, para los filtros
  const conteoTema = useMemo(() => {
    const hoy = new Date();
    const hastaDomingo = 7 - (hoy.getDay() === 0 ? 7 : hoy.getDay());
    const m: Record<string, number> = {};
    contactos.forEach((c) => {
      if (!entraEnLaSemana(c, hastaDomingo)) return;
      const t = tematicaDe(c);
      m[t.id] = (m[t.id] ?? 0) + 1;
    });
    return m;
  }, [contactos]);
  // Al contactar al último de una temática, se vuelve a ver toda la semana
  const filtroTema = conteoTema[temaElegido] ? temaElegido : 'todas';

  /* ---- Qué entra en la semana: lo vencido más lo que vence hasta el domingo ---- */
  const cuentas = useMemo(() => {
    const hoy = new Date();
    const hastaDomingo = 7 - (hoy.getDay() === 0 ? 7 : hoy.getDay());

    const pendientes = contactos
      .filter((c) => entraEnLaSemana(c, hastaDomingo))
      .map((c) => ({ c, tema: tematicaDe(c), dias: diasHasta(c.next_touch) }))
      .filter((x) => filtroTema === 'todas' || x.tema.id === filtroTema);

    const porEmpresa = new Map<string, typeof pendientes>();
    pendientes.forEach((p) => {
      const lista = porEmpresa.get(p.c.empresa) ?? [];
      lista.push(p);
      porEmpresa.set(p.c.empresa, lista);
    });

    return [...porEmpresa.entries()]
      .map(([empresa, lista]) => ({
        empresa,
        subgrupos: tieneSubgrupos(lista.map((x) => x.c)),
        // Por área y, dentro de ella, sin fecha válida va primero: es lo que más urge ordenar
        lista: [...lista].sort(
          (a, b) => compararArea(a.c, b.c) || (a.dias ?? -Infinity) - (b.dias ?? -Infinity)
        ),
        urgencia: Math.min(...lista.map((x) => x.dias ?? -Infinity)),
        duenos: [...new Set(lista.map((x) => x.c.manager_id))],
      }))
      .sort((a, b) => a.urgencia - b.urgencia);
  }, [contactos, filtroTema]);

  const restantes = cuentas.reduce(
    (s, g) => s + g.lista.filter((x) => !hechos.includes(x.c.id)).length,
    0
  );
  const vencidos = cuentas.reduce(
    (s, g) => s + g.lista.filter((x) => x.dias === null || x.dias < 0).length,
    0
  );

  /* ---- Avance: sale de lo registrado de lunes a hoy, así no se pierde al recargar
     ni depende del filtro. Quien ya se contactó y sigue tocando esta semana cuenta
     como pendiente. ---- */
  const { contactados, totalSemana } = useMemo(() => {
    const hoy = new Date();
    const hastaDomingo = 7 - (hoy.getDay() === 0 ? 7 : hoy.getDay());
    const pendientes = contactos.filter((c) => entraEnLaSemana(c, hastaDomingo));
    const listos =
      contactos.filter((c) => !entraEnLaSemana(c, hastaDomingo) && tocadoEstaSemana(c, hastaDomingo)).length +
      pendientes.filter((c) => hechos.includes(c.id)).length;
    const porHacer = pendientes.filter((c) => !hechos.includes(c.id)).length;
    return { contactados: listos, totalSemana: listos + porHacer };
  }, [contactos, hechos]);
  const avance = totalSemana > 0 ? Math.round((contactados / totalSemana) * 100) : 100;

  /* ---- Modo enfoque: una tarjeta a la vez, sin nada alrededor ---- */
  if (modo === 'enfoque') {
    const cola = cuentas
      .flatMap((g) => g.lista)
      .filter((x) => !hechos.includes(x.c.id) && !saltados.includes(x.c.id));
    const actual = cola[0];
    const totalEnfoque = colaEnfoque.length;
    const hechosCuenta = colaEnfoque.filter((id) => !cola.some((x) => x.c.id === id)).length;
    const tocados = colaEnfoque.filter((id) => !saltados.includes(id)).length;

    if (!actual) {
      return (
        <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center p-6 text-center">
          <span className="notch mb-4 bg-verde px-6 py-4 text-2xl">✓</span>
          <h2 className="display text-2xl">
            {tocados === 0
              ? 'Nada pendiente'
              : tocados === 1
                ? '1 contacto tocado'
                : `${tocados} contactos tocados`}
          </h2>
          <p className="mt-2 text-sm text-tinta/70">
            {saltados.length > 0
              ? `${saltados.length === 1 ? 'Uno quedó' : `${saltados.length} quedaron`} para después.`
              : 'Tu semana está cerrada.'}
          </p>
          <button onClick={() => setModo('lista')} className="btn-ghost mt-5 px-4 py-2 text-sm">
            Volver a la lista
          </button>
        </div>
      );
    }

    const { c, tema, dias } = actual;
    const mgr = managers[c.manager_id];
    const abierto = medioAbierto === c.id;

    return (
      <div className="mx-auto max-w-lg p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <span className="kicker">
            {hechosCuenta + 1} de {totalEnfoque}
          </span>
          <button
            onClick={() => setModo('lista')}
            className="text-xs font-semibold text-tinta/70 hover:text-mbc"
          >
            Salir del enfoque ✕
          </button>
        </div>
        <div className="mb-4">
          <Progress porcentaje={(hechosCuenta / Math.max(1, totalEnfoque)) * 100} color="#1F6FEB" />
        </div>

        <Card className="p-4 text-center sm:p-6">
          <span
            className="notch mx-auto mb-3 flex h-12 w-12 items-center justify-center text-2xl sm:mb-4 sm:h-16 sm:w-16 sm:text-3xl"
            style={{ backgroundColor: tema.soft }}
          >
            {tema.icono}
          </span>
          <div className="kicker" style={{ color: tema.color }}>
            {tema.etiqueta}
          </div>
          <h2 className="display mt-2 text-[26px]">{c.nombre}</h2>
          <p className="mt-1 text-sm text-tinta/70">
            {c.cargo} · <span className="font-semibold text-mbc">{c.empresa}</span>
          </p>
          <p className="mx-auto mt-3 max-w-md rounded-lg bg-acento-100 px-3 py-2 text-sm text-tinta">
            <span className="font-semibold text-mbc">💬 Tema sugerido:</span> {temaSugerido(c, ultimas[c.id])}
          </p>

          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <span
              className="chip"
              style={{
                backgroundColor: dias === null || dias < 0 ? '#FBEBEB' : '#F3F6FA',
                color: dias === null || dias < 0 ? '#A62222' : '#5B6675',
              }}
            >
              {textoPlazo(dias)}
            </span>
            <span className="chip bg-ceramica text-tinta">{c.prioridad}</span>
            {mgr && <Avatar iniciales={mgr.iniciales} nombre={mgr.nombre} size={22} />}
          </div>

          {c.oportunidad && (
            <p className="mt-4 rounded-xl bg-acento-100 p-3 text-sm text-mbc">
              <span className="font-semibold">En juego:</span> {c.oportunidad}
            </p>
          )}

          {abierto ? (
            <div className="mt-5">
              <div className="kicker mb-2">
                ¿Por qué medio lo contactaste?
                {onRegistrarAccion && (
                  <span className="ml-1 normal-case tracking-normal text-tinta/80">
                    · {rapido ? 'elige uno y queda marcado' : 'luego anotas el detalle'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {MEDIOS.map((m) => (
                  <button
                    key={m}
                    onClick={() => elegirMedio(c, m)}
                    disabled={guardando === c.id}
                    className="rounded-full bg-ceramica px-4 py-2 text-sm font-semibold text-mbc transition-colors hover:bg-acento hover:text-white disabled:opacity-50"
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex justify-center gap-4">
                <button
                  onClick={() => setMedioAbierto(null)}
                  className="text-xs text-tinta/75 hover:underline"
                >
                  Cancelar
                </button>
                {onRegistrarAccion && (
                  <button
                    onClick={() => setRapido((r) => !r)}
                    className="text-xs text-tinta/75 hover:underline"
                  >
                    {rapido ? 'Prefiero anotar el detalle' : 'Solo marcar, sin detalle'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-2 sm:mt-6">
              <AccionesContacto
                nombre={c.nombre}
                telefono={c.telefono}
                email={c.email}
                onUsado={() => setMedioAbierto(c.id)}
                onAgregarTelefono={onAgregarTelefono && (() => onAgregarTelefono(c))}
              />
              <button
                onClick={() => setMedioAbierto(c.id)}
                className="btn-primary w-full py-3.5 text-sm"
              >
                Contactado
              </button>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    if (onPosponer) await onPosponer(c, 7);
                    setSaltados((p) => [...p, c.id]);
                  }}
                  disabled={!onPosponer}
                  className="btn-ghost flex-1 py-3 text-sm"
                >
                  Posponer 7 días
                </button>
                <button
                  onClick={() => setSaltados((p) => [...p, c.id])}
                  className="btn-ghost flex-1 py-3 text-sm"
                >
                  Saltar
                </button>
              </div>
              {onDescartar &&
                (porDescartar === c.id ? (
                  <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-1">
                    <span className="w-full text-xs text-tinta/70 sm:w-auto">¿No contactar más a esta persona?</span>
                    <button
                      onClick={() => setPorDescartar(null)}
                      className="btn-ghost px-3 py-2 text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={() => void descartar(c)}
                      disabled={guardando === c.id}
                      className="btn-primary px-3 py-2 text-xs"
                      style={{ backgroundColor: '#A62222' }}
                    >
                      {guardando === c.id ? '…' : 'Sí, descartar'}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setPorDescartar(c.id)}
                    className="block w-full pt-1 text-xs text-tinta/75 hover:underline"
                  >
                    Descartar: no contactar más
                  </button>
                ))}
              <Link
                href={`/plantillas?situacion=${tema.plantilla}&contacto=${c.id}`}
                className="block pt-2 text-xs font-semibold text-acento hover:underline"
              >
                ✍ Ver qué decirle
              </Link>
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1180px] p-4 sm:p-6">
      <PageHeader
        kicker={`Semana del ${new Date().toLocaleDateString('es', { day: '2-digit', month: 'long' })}`}
        titulo={
          restantes === 0
            ? '¡Semana cerrada! No queda nadie por contactar'
            : `Te toca contactar a ${restantes} ${restantes === 1 ? 'persona' : 'personas'} en ${cuentas.length} ${cuentas.length === 1 ? 'cuenta' : 'cuentas'}`
        }
        bajada={
          vencidos > 0
            ? `${vencidos} ${vencidos === 1 ? 'ya venció' : 'ya vencieron'} su cadencia · empieza por arriba, están ordenadas por urgencia`
            : 'Ninguno está vencido todavía: vas al día'
        }
        acciones={
          <>
            {restantes > 0 && (
              <button
                onClick={() => {
                  setSaltados([]);
                  setColaEnfoque(
                    cuentas.flatMap((g) => g.lista.map((x) => x.c.id)).filter((id) => !hechos.includes(id))
                  );
                  setModo('enfoque');
                }}
                className="btn-primary px-4 py-2 text-xs"
              >
                ▶ Modo enfoque
              </button>
            )}
            <Link href="/dashboard" className="btn-ghost px-3 py-2 text-xs">
              Ver el dashboard →
            </Link>
          </>
        }
      />

      {/* Avance de la semana */}
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="kicker">Avance de la semana</span>
          <span className="tnum text-sm font-semibold text-mbc">
            {contactados} de {totalSemana} contactados · {avance}%
          </span>
        </div>
        <div className="mt-2">
          <Progress porcentaje={avance} color={avance === 100 ? '#2E9E5B' : '#1F6FEB'} />
        </div>
      </Card>

      <TarjetaAlertas />

      {/* Filtro por temática: en celular, una sola fila que se desliza */}
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-start">
        <div className="tira -mx-4 px-4 py-0.5 sm:-mx-6 sm:px-6 md:mx-0 md:flex-1 md:flex-wrap md:p-0">
        <button
          onClick={() => setFiltroTema('todas')}
          className="chip"
          style={{
            backgroundColor: filtroTema === 'todas' ? '#0A3A6B' : '#fff',
            color: filtroTema === 'todas' ? '#fff' : '#2B3440',
          }}
        >
          Todas · {Object.values(conteoTema).reduce((a, b) => a + b, 0)}
        </button>
        {Object.values(TEMATICAS).map((t) => {
          const n = conteoTema[t.id] ?? 0;
          if (n === 0) return null;
          const activa = filtroTema === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setFiltroTema(activa ? 'todas' : t.id)}
              className="chip"
              style={{
                backgroundColor: activa ? t.color : t.soft,
                color: activa ? '#fff' : t.color,
              }}
            >
              {t.icono} {t.etiqueta} · {n}
            </button>
          );
        })}
        </div>
        {cuentas.length > 0 && (
          <button
            onClick={() => {
              setMinimizada((v) => !v);
              setAlternadas([]);
            }}
            aria-pressed={minimizada}
            className="btn-ghost shrink-0 self-end px-3 py-1.5 text-xs md:self-auto"
          >
            {minimizada ? '▾ Expandir todo' : '▸ Minimizar por cliente'}
          </button>
        )}
      </div>

      {cuentas.length === 0 ? (
        <Card>
          <EmptyState
            titulo="Nada pendiente esta semana"
            detalle="Ningún contacto vence antes del domingo ni quedó rezagado."
            accion={
              <Link href="/contactos" className="btn-ghost mt-2 px-3 py-2 text-xs">
                Ver toda la cartera
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {cuentas.map((g) => {
            const pendientesCuenta = g.lista.filter((x) => !hechos.includes(x.c.id)).length;
            const cerrada = pendientesCuenta === 0;
            const porHacer = g.lista.filter((x) => !hechos.includes(x.c.id));
            const vencidosCuenta = porHacer.filter((x) => x.dias !== null && x.dias < 0).length;
            const sinFechaCuenta = porHacer.filter((x) => x.dias === null).length;
            const p1Cuenta = porHacer.filter((x) => x.c.prioridad === 'P1').length;
            const desplegada = minimizada === alternadas.includes(g.empresa);
            return (
              // min-w-0: sin esto el hijo del grid no baja de su ancho de contenido
              <div key={g.empresa} className="min-w-0 space-y-2">
                {/* Cabecera de la cuenta */}
                <button
                  type="button"
                  onClick={() =>
                    setAlternadas((l) =>
                      l.includes(g.empresa) ? l.filter((e) => e !== g.empresa) : [...l, g.empresa]
                    )
                  }
                  aria-expanded={desplegada}
                  title={desplegada ? 'Ocultar los contactos' : 'Ver los contactos'}
                  className="notch flex w-full flex-wrap items-center justify-between gap-2 px-5 py-3 text-left"
                  style={{ backgroundColor: cerrada ? '#2E9E5B' : '#0A3A6B' }}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/60">
                      Cuenta
                    </div>
                    <div className="truncate text-sm font-semibold text-white">
                      <span aria-hidden="true">{desplegada ? '▾' : '▸'}</span> {g.empresa}
                    </div>
                    {!desplegada && !cerrada && (
                      <div className="tnum mt-0.5 text-xs text-white/80">
                        {vencidosCuenta} {vencidosCuenta === 1 ? 'vencido' : 'vencidos'} · {sinFechaCuenta} sin fecha · {p1Cuenta} P1
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex -space-x-2">
                      {g.duenos.map((id) =>
                        managers[id] ? (
                          <span key={id} className="rounded-full ring-2 ring-white/20">
                            <Avatar
                              iniciales={managers[id].iniciales}
                              nombre={managers[id].nombre}
                              size={24}
                              tono="acento"
                            />
                          </span>
                        ) : null
                      )}
                    </div>
                    <span className="chip bg-white/15 text-white">
                      {cerrada ? '✓ al día' : `${pendientesCuenta} por contactar`}
                    </span>
                  </div>
                </button>

                {/* Personas de la cuenta */}
                {desplegada && (
                <Card className="divide-y divide-ceramica p-0">
                  {g.lista.map(({ c, tema, dias }, i) => {
                    const abreArea =
                      g.subgrupos && (i === 0 || areaDe(g.lista[i - 1].c) !== areaDe(c));
                    const hecho = hechos.includes(c.id);
                    const abierto = medioAbierto === c.id;
                    const mgr = managers[c.manager_id];
                    return (
                      <Fragment key={c.id}>
                      {abreArea && (
                        <div className="bg-acento-100 px-4 py-2 text-xs font-semibold text-mbc">
                          {areaDe(c)}{' '}
                          <span className="font-normal text-tinta/70">
                            · {porHacer.filter((x) => areaDe(x.c) === areaDe(c)).length} por contactar
                          </span>
                        </div>
                      )}
                      {/* Se mide la tarjeta, no la pantalla: si es angosta, los botones bajan
                          a su propia fila y dejan el ancho al nombre y al tema sugerido */}
                      <div className="@container p-4">
                        <div className="flex flex-wrap items-start gap-3 @md:flex-nowrap">
                          {/* Temática como marca visual de la fila */}
                          <span
                            className="notch-sm flex h-11 w-11 shrink-0 items-center justify-center text-lg"
                            style={{ backgroundColor: hecho ? '#E7F6EE' : tema.soft }}
                            title={tema.etiqueta}
                          >
                            {hecho ? '✓' : tema.icono}
                          </span>

                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/contactos/${c.id}`}
                              className={cx(
                                '-my-2 block py-2 text-sm font-semibold hover:text-acento @md:truncate',
                                hecho ? 'text-tinta/40 line-through' : 'text-mbc'
                              )}
                            >
                              {c.nombre}
                            </Link>
                            <div className="truncate text-xs text-tinta/70">{c.cargo}</div>

                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <span
                                className="chip"
                                style={{ backgroundColor: tema.soft, color: tema.color }}
                              >
                                {tema.etiqueta}
                              </span>
                              <span
                                className="chip"
                                style={{
                                  backgroundColor: dias === null || dias < 0 ? '#FBEBEB' : '#F3F6FA',
                                  color: dias === null || dias < 0 ? '#A62222' : '#5B6675',
                                }}
                              >
                                {hecho ? 'contactado hoy' : textoPlazo(dias)}
                              </span>
                              <span className="chip bg-ceramica text-tinta">{c.prioridad}</span>
                              {mgr && <Avatar iniciales={mgr.iniciales} nombre={mgr.nombre} size={22} />}
                            </div>

                            {c.oportunidad && (
                              <div className="mt-2 truncate text-xs text-tinta/70">
                                <span className="font-semibold text-mbc">En juego:</span>{' '}
                                {c.oportunidad}
                              </div>
                            )}
                            <div className="mt-1.5 text-xs text-tinta/80">
                              <span className="font-semibold text-mbc">💬 Tema sugerido:</span>{' '}
                              {temaSugerido(c, ultimas[c.id])}
                            </div>
                            {!hecho && (
                              <AccionesContacto
                                nombre={c.nombre}
                                telefono={c.telefono}
                                email={c.email}
                                onUsado={() => setMedioAbierto(c.id)}
                                onAgregarTelefono={onAgregarTelefono && (() => onAgregarTelefono(c))}
                                className="mt-3"
                              />
                            )}
                          </div>

                          {!hecho && porDescartar === c.id && (
                            <div className="flex w-full flex-wrap items-center gap-2 @md:w-auto @md:shrink-0 @md:flex-nowrap">
                              <span className="w-full text-xs text-tinta/70 @md:w-auto">¿No contactar más?</span>
                              {/* Cancelar va primero, donde estaba Descartar: un doble toque no descarta */}
                              <button
                                onClick={() => setPorDescartar(null)}
                                className="btn-ghost flex-1 px-3 py-2 text-xs @md:flex-none"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={() => void descartar(c)}
                                disabled={guardando === c.id}
                                className="btn-primary flex-1 px-3 py-2 text-xs @md:flex-none"
                                style={{ backgroundColor: '#A62222' }}
                              >
                                {guardando === c.id ? '…' : 'Sí, descartar'}
                              </button>
                            </div>
                          )}
                          {!hecho && porDescartar !== c.id && (
                            <div className="flex w-full items-center gap-2 @md:w-auto @md:shrink-0">
                              {onDescartar && (
                                <button
                                  onClick={() => setPorDescartar(c.id)}
                                  title="Sacar de la agenda: se archiva y conserva su historial"
                                  className="btn-ghost flex-1 px-3 py-2 text-xs @md:flex-none"
                                >
                                  Descartar
                                </button>
                              )}
                              <button
                                onClick={() => setMedioAbierto(abierto ? null : c.id)}
                                disabled={!onMarcarContactado || guardando === c.id}
                                className="btn-primary flex-[2] px-3 py-2 text-xs @md:flex-none"
                              >
                                {guardando === c.id ? '…' : 'Contactado'}
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Paso 2: por qué medio */}
                        {abierto && !hecho && (
                          <div className="mt-3 rounded-xl bg-acento-100 p-3">
                            <div className="kicker mb-2">
                              ¿Por qué medio lo contactaste?
                              {onRegistrarAccion && (
                                <span className="ml-1 normal-case tracking-normal text-tinta/80">
                                  · {rapido ? 'elige uno y queda marcado' : 'luego anotas el detalle'}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {MEDIOS.map((m) => (
                                <button
                                  key={m}
                                  onClick={() => elegirMedio(c, m)}
                                  disabled={guardando === c.id}
                                  className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-mbc transition-colors hover:bg-acento hover:text-white disabled:opacity-50"
                                >
                                  {m}
                                </button>
                              ))}
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-3">
                              <Link
                                href={`/plantillas?situacion=${tema.plantilla}&contacto=${c.id}`}
                                className="text-[11px] font-semibold text-acento hover:underline"
                              >
                                ✍ Ver qué decirle ({tema.etiqueta.toLowerCase()})
                              </Link>
                              {onRegistrarAccion && (
                                <button
                                  onClick={() => setRapido((r) => !r)}
                                  className="text-[11px] font-semibold text-tinta/70 hover:underline"
                                >
                                  {rapido ? 'Prefiero anotar el detalle' : 'Solo marcar, sin detalle'}
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      </Fragment>
                    );
                  })}
                </Card>
                )}
              </div>
            );
          })}
        </div>
      )}

      {pie}
    </div>
  );
}
