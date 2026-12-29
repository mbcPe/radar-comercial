'use client';

/**
 * Portada de la app: lo accionable de la semana. El dashboard pasó a /dashboard.
 */

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase';
import { useScope } from '@/lib/viewScope';
import ModalRegistrarAccion from '@/components/ModalRegistrarAccion';
import ModalEditarContacto from '@/components/ModalEditarContacto';
import { CARTERA_CAMBIO, hoyISO, sugerirProximo, sumarDias } from '@/lib/cartera';
import AgendaView from '@/components/agenda/AgendaView';
import TarjetaCorreo from '@/components/correo/TarjetaCorreo';
import { MODO_D1, MODO_DEMO } from '@/lib/modoDemo';
import type { UltimaActividad } from '@/lib/tema';
import type { Contacto, Manager } from '@/components/dashboard/DashboardView';

export default function AgendaPage() {
  const supabase = createClient();
  const { scope } = useScope();

  const [managerId, setManagerId] = useState<string | null>(null);
  const [contactos, setContactos] = useState<Contacto[]>([]);
  const [ultimas, setUltimas] = useState<Record<string, UltimaActividad>>({});
  const [managers, setManagers] = useState<Record<string, Manager>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seleccionado, setSeleccionado] = useState<{ c: Contacto; medio?: string } | null>(null);
  /** Contacto cuyos datos se editan tras registrar la acción. */
  const [editandoId, setEditandoId] = useState<string | null>(null);

  async function cargarContactos(mgrId: string | null, alcance: string) {
    let q = supabase
      .from('contactos')
      .select(
        'id, nombre, empresa, area, cargo, prioridad, last_touch, next_touch, estado, pausa_hasta, oportunidad, manager_id, pais, cumple, email, telefono'
      )
      .neq('archivado', true);
    if (alcance === 'propia' && mgrId) q = q.eq('manager_id', mgrId);

    const { data, error: err } = await q;
    if (err) {
      setError(err.message);
      return;
    }
    setError(null);
    setContactos(data || []);

    // Última actividad de cada contacto: alimenta el "tema sugerido" de la agenda
    const { data: acts } = await supabase
      .from('actividades')
      .select('contacto_id, fecha, created_at, resultado, proximos_pasos, pasos_hecho')
      .order('fecha', { ascending: false });
    const mapa: Record<string, UltimaActividad> = {};
    (acts || []).forEach((a: UltimaActividad & { contacto_id: string }) => {
      if (!mapa[a.contacto_id]) mapa[a.contacto_id] = a;
    });
    setUltimas(mapa);
  }

  useEffect(() => {
    async function init() {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!authUser) return;

      const { data: yo } = await supabase
        .from('managers')
        .select('id')
        .eq('email', authUser.email)
        .single();

      const id = yo?.id ?? null;
      setManagerId(id);
      await cargarContactos(id, scope);

      const { data: mgrs } = await supabase.from('managers').select('id, nombre, iniciales');
      const mapa: Record<string, Manager> = {};
      mgrs?.forEach((m) => {
        mapa[m.id] = m;
      });
      setManagers(mapa);

      setLoading(false);
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, scope]);

  /** Tras un cambio: refresca la agenda y el contador del menú. */
  async function recargar() {
    await cargarContactos(managerId, scope);
    window.dispatchEvent(new Event(CARTERA_CAMBIO));
  }

  /** Registra el contacto y mueve la fecha del próximo según la prioridad. */
  async function marcarContactado(c: Contacto, medio: string) {
    if (!managerId) return;

    const hoy = hoyISO();
    const proximo = sugerirProximo(c.prioridad, hoy);

    const { error: errAct } = await supabase.from('actividades').insert({
      contacto_id: c.id,
      autor_id: managerId,
      tipo: medio,
      fecha: hoy,
      resultado: `Contacto registrado desde la agenda (${medio})`,
    });
    if (errAct) {
      setError(`No se pudo registrar la actividad: ${errAct.message}`);
      throw errAct;
    }

    const { error: errCon } = await supabase
      .from('contactos')
      .update({ last_touch: hoy, next_touch: proximo })
      .eq('id', c.id);
    if (errCon) {
      setError(
        `La actividad quedó registrada, pero no se movió el próximo contacto: ${errCon.message}`
      );
      throw errCon;
    }

    await recargar();
  }

  /** Mueve la fecha del próximo contacto sin registrar actividad. */
  async function posponer(c: Contacto, dias: number) {
    const nueva = sumarDias(dias);
    const { error: err } = await supabase
      .from('contactos')
      .update({ next_touch: nueva })
      .eq('id', c.id);
    if (err) {
      setError(`No se pudo posponer: ${err.message}`);
      throw err;
    }
    await recargar();
  }

  /** Saca al contacto de la agenda: se archiva y conserva su historial. */
  async function descartar(c: Contacto) {
    const { error: err } = await supabase
      .from('contactos')
      .update({ archivado: true, archivado_en: new Date().toISOString() })
      .eq('id', c.id);
    if (err) {
      setError(`No se pudo descartar: ${err.message}`);
      throw err;
    }
    await recargar();
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm text-mbc/70">
        <span className="h-2 w-2 animate-pulse rounded-full bg-acento" />
        Cargando tu semana…
      </div>
    );
  }

  return (
    <>
      {error && (
        <div className="mx-auto max-w-[1180px] px-6 pt-6">
          <div
            className="notch px-4 py-3 text-sm text-white"
            style={{ backgroundColor: '#D64545' }}
            role="alert"
          >
            {error}
          </div>
        </div>
      )}

      <AgendaView
        contactos={contactos}
        managers={managers}
        onMarcarContactado={marcarContactado}
        onRegistrarAccion={(c, medio) => setSeleccionado({ c, medio })}
        onPosponer={posponer}
        onDescartar={descartar}
        onAgregarTelefono={(c) => setEditandoId(c.id)}
        ultimas={ultimas}
        pie={
          // El correo vive en D1: la versión Supabase no lo tiene
          (MODO_D1 || MODO_DEMO) && (
            <TarjetaCorreo
              contactos={contactos}
              onRegistrarAccion={(c) => setSeleccionado({ c, medio: 'Email' })}
            />
          )
        }
      />

      {seleccionado && managerId && (
        <ModalRegistrarAccion
          contactoId={seleccionado.c.id}
          contactoNombre={seleccionado.c.nombre}
          contactoCargo={seleccionado.c.cargo || ''}
          contactoEmpresa={seleccionado.c.empresa}
          contactoPrioridad={seleccionado.c.prioridad}
          contactoOportunidad={seleccionado.c.oportunidad || ''}
          autorId={managerId}
          autorNombre=""
          tipoInicial={seleccionado.medio}
          onClose={() => setSeleccionado(null)}
          onSaved={recargar}
          onEditarContacto={() => setEditandoId(seleccionado.c.id)}
        />
      )}

      {editandoId && (
        <ModalEditarContacto
          isOpen
          contacto={{ id: editandoId }}
          onClose={() => setEditandoId(null)}
          onSuccess={recargar}
        />
      )}
    </>
  );
}
