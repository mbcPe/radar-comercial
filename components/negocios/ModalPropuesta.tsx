'use client';

import { useRef, useState } from 'react';
import Ventana from '@/components/ui/Ventana';
import { hoyISO } from '@/lib/cartera';
import { MODO_DEMO } from '@/lib/modoDemo';
import { ETAPAS, MONEDAS, MOTIVOS, type Propuesta } from '@/lib/negocios';
import { guardarNegocio } from '@/lib/negociosCliente';
import type { ContactoMin, ManagerMin } from './comun';
import { CAMPO, Campo, ContactoFijo, ErrorFormulario, Pie, SelectorContacto } from './formulario';
import type { PrecargaContrato } from './ModalContrato';

type Props = {
  /** Sin propuesta se crea una nueva. */
  propuesta?: Propuesta;
  /** Contacto ya decidido (al abrir desde su ficha). */
  contactoFijo?: ContactoMin;
  contactos: ContactoMin[];
  managers: ManagerMin[];
  yo: string;
  admin: boolean;
  onClose: () => void;
  onSaved: () => void;
  onRegistrarContrato: (precarga: PrecargaContrato) => void;
};

export default function ModalPropuesta({
  propuesta, contactoFijo, contactos, managers, yo, admin, onClose, onSaved, onRegistrarContrato,
}: Props) {
  // Ganada y ya registrada como proyecto: la etapa no se puede cambiar
  const yaGanada = propuesta?.etapa === 'ganada';
  const [form, setForm] = useState({
    nombre: propuesta?.nombre ?? '',
    contacto_id: propuesta?.contacto_id ?? contactoFijo?.id ?? '',
    manager_id: propuesta?.manager_id ?? yo,
    etapa: propuesta?.etapa ?? 'preparacion',
    monto: propuesta?.monto?.toString() ?? '',
    moneda: propuesta?.moneda ?? 'USD',
    fecha_envio: propuesta?.fecha_envio ?? '',
    ultima_respuesta: propuesta?.ultima_respuesta ?? '',
    proximo_paso: propuesta?.proximo_paso ?? '',
    proxima_fecha: propuesta?.proxima_fecha ?? '',
    motivo: propuesta?.motivo ?? '',
    motivo_detalle: propuesta?.motivo_detalle ?? '',
    fecha_cierre: propuesta?.fecha_cierre ?? hoyISO(),
    notas: propuesta?.notas ?? '',
  });
  const [mostrarMonto, setMostrarMonto] = useState(true);
  const [confirmando, setConfirmando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const enCurso = useRef(false);
  const [error, setError] = useState('');
  const [ganada, setGanada] = useState<PrecargaContrato | null>(null);

  const cambiar = (campo: keyof typeof form, valor: string) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setConfirmando(false);
  };
  const cerrada = form.etapa === 'ganada' || form.etapa === 'perdida';
  const enviada = form.etapa === 'enviada' || form.etapa === 'negociacion';
  const seGana = form.etapa === 'ganada' && !yaGanada;

  async function guardar() {
    if (enCurso.current) return;
    enCurso.current = true;
    setGuardando(true);
    setError('');
    const r = await guardarNegocio({
      tipo: 'propuesta',
      id: propuesta?.id,
      datos: { ...form, monto: form.monto === '' ? null : Number(form.monto) },
      mostrar_monto: seGana && form.moneda === 'USD' && mostrarMonto,
    });
    enCurso.current = false;
    setGuardando(false);
    if (!r.datos) {
      setConfirmando(false);
      setError(r.error ?? 'No se pudo guardar.');
      return;
    }
    onSaved();
    if (!seGana) {
      onClose();
      return;
    }
    const fila = r.datos.fila as Propuesta;
    setGanada({
      nombre: fila.nombre,
      contacto_id: fila.contacto_id,
      manager_id: fila.manager_id,
      monto: fila.monto,
      moneda: fila.moneda,
      propuesta_id: fila.id,
    });
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!form.contacto_id) {
      setError('Elige un contacto de la lista.');
      return;
    }
    // Ganar no tiene vuelta atrás: se pide confirmación
    if (seGana && !confirmando) {
      setError('');
      setConfirmando(true);
      return;
    }
    void guardar();
  }

  if (ganada) {
    // Otra clave: ventana nueva, sin el aviso de "salir sin guardar"
    return (
      <Ventana key="ganada" titulo="Propuesta ganada" onClose={onClose} ancho="sm:max-w-md">
        <div className="p-4 sm:p-6">
          <p className="text-sm text-tinta">
            {MODO_DEMO
              ? 'Modo demo: no se guardó nada. En la app real, se sumaría a Proyectos ganados.'
              : 'Se guardó y se sumó a Proyectos ganados.'}{' '}
            ¿Registras su contrato ahora para no perder el vencimiento?
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-ghost min-h-11 px-4 text-sm">
              Ahora no
            </button>
            <button type="button" onClick={() => onRegistrarContrato(ganada)} className="btn-primary min-h-11 px-4 text-sm">
              Registrar contrato
            </button>
          </div>
        </div>
      </Ventana>
    );
  }

  return (
    <Ventana key="formulario" titulo={propuesta ? 'Editar propuesta' : 'Nueva propuesta'} onClose={onClose}>
      <form onSubmit={enviar} className="p-4 sm:p-6">
        {contactoFijo && <ContactoFijo contacto={contactoFijo} />}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre de la propuesta *" ancho>
            <input className={CAMPO} required maxLength={160} value={form.nombre} onChange={(e) => cambiar('nombre', e.target.value)} />
          </Campo>

          {!contactoFijo && (
            <SelectorContacto
              opciones={contactos.filter((c) => c.manager_id === yo && !c.archivado)}
              actual={contactos.find((c) => c.id === form.contacto_id)}
              onElegir={(v) => cambiar('contacto_id', v)}
            />
          )}

          {admin && (
            <Campo etiqueta="Responsable" ancho>
              <select className={CAMPO} value={form.manager_id} onChange={(e) => cambiar('manager_id', e.target.value)}>
                {managers.filter((m) => m.activo || m.id === form.manager_id).map((m) => (
                  <option key={m.id} value={m.id}>{m.nombre}</option>
                ))}
              </select>
            </Campo>
          )}

          <Campo etiqueta="Etapa *" ancho>
            <select className={CAMPO} disabled={yaGanada} value={form.etapa} onChange={(e) => { cambiar('etapa', e.target.value); cambiar('motivo', ''); }}>
              {ETAPAS.map((x) => (
                <option key={x.value} value={x.value}>{x.label}</option>
              ))}
            </select>
          </Campo>

          <Campo etiqueta="Monto (opcional)">
            <input className={CAMPO} type="number" inputMode="decimal" min="0" max="1000000000" step="0.01" value={form.monto} onChange={(e) => cambiar('monto', e.target.value)} />
          </Campo>
          <Campo etiqueta="Moneda">
            <select className={CAMPO} value={form.moneda} onChange={(e) => cambiar('moneda', e.target.value)}>
              {MONEDAS.map((x) => (
                <option key={x.value} value={x.value}>{x.label}</option>
              ))}
            </select>
          </Campo>

          {enviada && (
            <>
              <Campo etiqueta="Fecha de envío *">
                <input className={CAMPO} type="date" required value={form.fecha_envio} onChange={(e) => cambiar('fecha_envio', e.target.value)} />
              </Campo>
              <Campo etiqueta="Última respuesta del cliente">
                <input className={CAMPO} type="date" value={form.ultima_respuesta} onChange={(e) => cambiar('ultima_respuesta', e.target.value)} />
              </Campo>
            </>
          )}

          {!cerrada && (
            <>
              <Campo etiqueta="Próximo paso *">
                <input className={CAMPO} required maxLength={300} value={form.proximo_paso} onChange={(e) => cambiar('proximo_paso', e.target.value)} />
              </Campo>
              <Campo etiqueta="Fecha del próximo paso *">
                <input className={CAMPO} type="date" required value={form.proxima_fecha} onChange={(e) => cambiar('proxima_fecha', e.target.value)} />
              </Campo>
            </>
          )}

          {cerrada && (
            <>
              <Campo etiqueta="Motivo *">
                <select className={CAMPO} required value={form.motivo} onChange={(e) => cambiar('motivo', e.target.value)}>
                  <option value="">Elige un motivo</option>
                  {MOTIVOS[form.etapa as 'ganada' | 'perdida'].map((x) => (
                    <option key={x.value} value={x.value}>{x.label}</option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Fecha de cierre">
                <input className={CAMPO} type="date" value={form.fecha_cierre} onChange={(e) => cambiar('fecha_cierre', e.target.value)} />
              </Campo>
              <Campo etiqueta="Detalle del motivo" ancho>
                <textarea className={`${CAMPO} resize-y`} rows={2} maxLength={500} value={form.motivo_detalle} onChange={(e) => cambiar('motivo_detalle', e.target.value)} />
              </Campo>
            </>
          )}

          <Campo etiqueta="Notas" ancho>
            <textarea className={`${CAMPO} resize-y`} rows={3} maxLength={2000} value={form.notas} onChange={(e) => cambiar('notas', e.target.value)} />
          </Campo>
        </div>

        {seGana && form.moneda === 'USD' && (
          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2 text-sm text-tinta">
            <input type="checkbox" className="h-5 w-5 shrink-0" checked={mostrarMonto} onChange={(e) => setMostrarMonto(e.target.checked)} />
            Mostrar el monto al equipo en Proyectos ganados
          </label>
        )}
        {seGana && (
          <p className="mt-3 rounded-md bg-naranja-100 p-3 text-sm text-mbc">
            Al marcarla como ganada se suma a Proyectos ganados, visible para todo el equipo, y ya no se puede reabrir.
            {form.moneda !== 'USD' && ' Como está en soles, allí aparecerá sin monto.'}
          </p>
        )}
        {yaGanada && <p className="mt-3 text-xs text-arena">Esta propuesta ya está ganada y no se puede reabrir.</p>}

        {error && <ErrorFormulario mensaje={error} />}

        {confirmando ? (
          <div role="alertdialog" aria-label="Confirmar propuesta ganada" className="mt-6 rounded-md border border-ceramica-300 bg-naranja-100 p-3">
            <p className="text-sm font-semibold text-mbc">¿Confirmas que se ganó? No podrás reabrirla.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" autoFocus onClick={() => setConfirmando(false)} className="btn-ghost min-h-11 px-4 text-sm">
                Volver
              </button>
              <button type="submit" disabled={guardando} className="btn-primary min-h-11 px-4 text-sm disabled:opacity-50">
                {guardando ? 'Guardando…' : 'Sí, marcar como ganada'}
              </button>
            </div>
          </div>
        ) : (
          <Pie onClose={onClose} guardando={guardando} texto="Guardar" />
        )}
      </form>
    </Ventana>
  );
}
