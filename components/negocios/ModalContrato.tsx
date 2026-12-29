'use client';

import { useRef, useState } from 'react';
import Ventana from '@/components/ui/Ventana';
import { DOCUMENTOS, ESTADOS_CONTRATO, ESTADOS_DOC, MONEDAS, TIPOS_CONTRATO, type Contrato, type Moneda } from '@/lib/negocios';
import { guardarNegocio } from '@/lib/negociosCliente';
import type { ContactoMin, ManagerMin } from './comun';
import { CAMPO, Campo, ContactoFijo, ErrorFormulario, Pie, SelectorContacto } from './formulario';

/** Datos que llegan de una propuesta recién ganada. */
export type PrecargaContrato = {
  nombre: string;
  contacto_id: string;
  manager_id: string;
  monto: number | null;
  moneda: Moneda;
  propuesta_id: string;
};

type Props = {
  /** Sin contrato se crea uno nuevo. */
  contrato?: Contrato;
  precarga?: PrecargaContrato;
  contactoFijo?: ContactoMin;
  contactos: ContactoMin[];
  managers: ManagerMin[];
  yo: string;
  admin: boolean;
  onClose: () => void;
  onSaved: () => void;
};

export default function ModalContrato({
  contrato, precarga, contactoFijo, contactos, managers, yo, admin, onClose, onSaved,
}: Props) {
  const base = contrato ?? precarga;
  const [form, setForm] = useState({
    nombre: base?.nombre ?? '',
    contacto_id: base?.contacto_id ?? contactoFijo?.id ?? '',
    manager_id: base?.manager_id ?? yo,
    propuesta_id: base?.propuesta_id ?? null,
    tipo: contrato?.tipo ?? 'contrato',
    estado: contrato?.estado ?? 'vigente',
    fecha_inicio: contrato?.fecha_inicio ?? '',
    fecha_fin: contrato?.fecha_fin ?? '',
    aviso_dias: String(contrato?.aviso_dias ?? 30),
    doc_adenda: contrato?.doc_adenda ?? 'no_aplica',
    doc_oc: contrato?.doc_oc ?? 'no_aplica',
    doc_firma: contrato?.doc_firma ?? 'pendiente',
    proximo_paso: contrato?.proximo_paso ?? '',
    monto: base?.monto?.toString() ?? '',
    moneda: base?.moneda ?? 'USD',
    notas: contrato?.notas ?? '',
  });
  const [guardando, setGuardando] = useState(false);
  const enCurso = useRef(false);
  const [error, setError] = useState('');

  const cambiar = (campo: keyof typeof form, valor: string) => setForm((f) => ({ ...f, [campo]: valor }));

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!form.contacto_id) {
      setError('Elige un contacto de la lista.');
      return;
    }
    if (enCurso.current) return;
    enCurso.current = true;
    setGuardando(true);
    setError('');
    const r = await guardarNegocio({
      tipo: 'contrato',
      id: contrato?.id,
      datos: { ...form, aviso_dias: Number(form.aviso_dias), monto: form.monto === '' ? null : Number(form.monto) },
    });
    enCurso.current = false;
    setGuardando(false);
    if (!r.datos) {
      setError(r.error ?? 'No se pudo guardar.');
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <Ventana titulo={contrato ? 'Editar contrato' : 'Registrar contrato'} onClose={onClose}>
      <form onSubmit={enviar} className="p-4 sm:p-6">
        {contactoFijo && <ContactoFijo contacto={contactoFijo} />}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre del contrato *" ancho>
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

          <Campo etiqueta="Tipo">
            <select className={CAMPO} value={form.tipo} onChange={(e) => cambiar('tipo', e.target.value)}>
              {TIPOS_CONTRATO.map((x) => (
                <option key={x.value} value={x.value}>{x.label}</option>
              ))}
            </select>
          </Campo>
          {contrato && (
            <Campo etiqueta="Estado">
              <select className={CAMPO} value={form.estado} onChange={(e) => cambiar('estado', e.target.value)}>
                {ESTADOS_CONTRATO.map((x) => (
                  <option key={x.value} value={x.value}>{x.label}</option>
                ))}
              </select>
            </Campo>
          )}

          <Campo etiqueta="Fecha de inicio">
            <input className={CAMPO} type="date" max={form.fecha_fin || undefined} value={form.fecha_inicio} onChange={(e) => cambiar('fecha_inicio', e.target.value)} />
          </Campo>
          <Campo etiqueta="Fecha de fin *">
            <input className={CAMPO} type="date" required min={form.fecha_inicio || undefined} value={form.fecha_fin} onChange={(e) => cambiar('fecha_fin', e.target.value)} />
          </Campo>
          <Campo etiqueta="Avisar antes del vencimiento (días) *">
            <input className={CAMPO} type="number" inputMode="numeric" required min="1" max="180" step="1" value={form.aviso_dias} onChange={(e) => cambiar('aviso_dias', e.target.value)} />
          </Campo>

          {DOCUMENTOS.map((d) => (
            <Campo key={d.campo} etiqueta={d.label}>
              <select className={CAMPO} value={form[d.campo]} onChange={(e) => cambiar(d.campo, e.target.value)}>
                {ESTADOS_DOC.map((x) => (
                  <option key={x.value} value={x.value}>{x.label}</option>
                ))}
              </select>
            </Campo>
          ))}

          <Campo etiqueta="Próximo paso" ancho>
            <input className={CAMPO} maxLength={300} value={form.proximo_paso} onChange={(e) => cambiar('proximo_paso', e.target.value)} />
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
          <Campo etiqueta="Notas" ancho>
            <textarea className={`${CAMPO} resize-y`} rows={3} maxLength={2000} value={form.notas} onChange={(e) => cambiar('notas', e.target.value)} />
          </Campo>
        </div>

        {error && <ErrorFormulario mensaje={error} />}
        <Pie onClose={onClose} guardando={guardando} texto="Guardar" />
      </form>
    </Ventana>
  );
}
