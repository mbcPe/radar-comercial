'use client';

/** Abre el formulario que toque y pasa de propuesta ganada a contrato. */

import type { Contrato, Propuesta } from '@/lib/negocios';
import type { ContactoMin, ManagerMin } from './comun';
import ModalContrato, { type PrecargaContrato } from './ModalContrato';
import ModalPropuesta from './ModalPropuesta';

export type Abierta =
  | { tipo: 'propuesta'; propuesta?: Propuesta }
  | { tipo: 'contrato'; contrato?: Contrato; precarga?: PrecargaContrato }
  | null;

export default function Ventanas({
  abierta,
  onCambiar,
  ...comunes
}: {
  abierta: Abierta;
  onCambiar: (a: Abierta) => void;
  contactoFijo?: ContactoMin;
  contactos: ContactoMin[];
  managers: ManagerMin[];
  yo: string;
  admin: boolean;
  onSaved: () => void;
}) {
  const onClose = () => onCambiar(null);
  if (!abierta) return null;
  if (abierta.tipo === 'propuesta') {
    return (
      <ModalPropuesta
        {...comunes}
        propuesta={abierta.propuesta}
        onClose={onClose}
        onRegistrarContrato={(precarga) => onCambiar({ tipo: 'contrato', precarga })}
      />
    );
  }
  return <ModalContrato {...comunes} contrato={abierta.contrato} precarga={abierta.precarga} onClose={onClose} />;
}
