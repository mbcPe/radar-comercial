'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase';
import Ventana from '@/components/ui/Ventana';
import CampoCumple, { cumpleIncompleto, cumpleParaGuardar } from '@/components/ui/CampoCumple';
import { cadencia, esFechaLejana, PRIORIDADES, sugerirProximo } from '@/lib/cartera';
import { ROLES_COMPRA } from '@/lib/negocios';
import { CON_CRM } from '@/lib/duplicadosCliente';
import AvisoParecidos from '@/components/duplicados/AvisoParecidos';

type Props = {
  managerId: string;
  onClose: () => void;
  onSaved: () => void;
};

export default function ModalNuevoContacto({ managerId, onClose, onSaved }: Props) {
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fecha sugerida para next_touch según la prioridad por defecto (P2)
  const fechaSugerida = sugerirProximo('P2');

  const [form, setForm] = useState({
    nombre: '',
    empresa: '',
    cargo: '',
    area: '',
    email: '',
    telefono: '',
    cumple: '',
    pais: '',
    prioridad: 'P2',
    next_touch: fechaSugerida,
    oportunidad: '',
    notas: '',
    rol_compra: '',
  });

  // Cuando cambia la prioridad, recalcular fecha sugerida
  function handlePrioridadChange(nuevaPrio: string) {
    setForm({ ...form, prioridad: nuevaPrio, next_touch: sugerirProximo(nuevaPrio) });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (cumpleIncompleto(form.cumple)) {
      setError('El cumpleaños necesita día y mes (el año es opcional).');
      return;
    }
    setLoading(true);
    setError('');

    const { error: insertError } = await supabase.from('contactos').insert({
      nombre: form.nombre,
      empresa: form.empresa,
      cargo: form.cargo || null,
      area: form.area || null,
      email: form.email || null,
      telefono: form.telefono || null,
      cumple: cumpleParaGuardar(form.cumple),
      pais: form.pais || null,
      prioridad: form.prioridad,
      next_touch: form.next_touch,
      oportunidad: form.oportunidad || null,
      notas: form.notas || null,
      estado: 'activo',
      ...(CON_CRM ? { rol_compra: form.rol_compra || null } : {}),
      manager_id: managerId,
    });

    if (insertError) {
      setError(insertError.message);
      setLoading(false);
      return;
    }

    setLoading(false);
    onSaved();
    onClose();
  }

  return (
    <Ventana titulo="Registrar nuevo contacto" onClose={onClose}>
        <form onSubmit={handleSubmit} className="p-4 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-tinta mb-1">
                Nombre completo *
              </label>
              <input
                type="text"
                required
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                className="w-full px-3 py-2 border border-ceramica-300 rounded-md text-sm text-mbc focus:outline-none focus:ring-2"
                style={{ '--tw-ring-color': '#0A3A6B' } as React.CSSProperties}
                placeholder="Ej. María Torres"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-tinta mb-1">
                Empresa *
              </label>
              <input
                type="text"
                required
                value={form.empresa}
                onChange={(e) => setForm({ ...form, empresa: e.target.value })}
                className="w-full px-3 py-2 border border-ceramica-300 rounded-md text-sm text-mbc focus:outline-none focus:ring-2"
                placeholder="Ej. Interbank"
              />
            </div>

            {CON_CRM && <AvisoParecidos nuevo={form} />}

            <div>
              <label className="block text-xs font-medium text-tinta mb-1">Cargo</label>
              <input
                type="text"
                value={form.cargo}
                onChange={(e) => setForm({ ...form, cargo: e.target.value })}
                className="w-full px-3 py-2 border border-ceramica-300 rounded-md text-sm text-mbc focus:outline-none focus:ring-2"
                placeholder="Ej. Head de Riesgos"
              />
            </div>

            {CON_CRM && (
              <div>
              <label htmlFor="nuevo-rol" className="block text-xs font-medium text-tinta mb-1">
                Rol en la compra
              </label>
              <select
                id="nuevo-rol"
                value={form.rol_compra}
                onChange={(e) => setForm({ ...form, rol_compra: e.target.value })}
                className="field min-h-11"
              >
                <option value="">Sin definir</option>
                {ROLES_COMPRA.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-tinta mb-1">Área</label>
              <input
                type="text"
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="w-full px-3 py-2 border border-ceramica-300 rounded-md text-sm text-mbc focus:outline-none focus:ring-2"
                placeholder="Ej. Riesgos"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-tinta mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 border border-ceramica-300 rounded-md text-sm text-mbc focus:outline-none focus:ring-2"
                placeholder="contacto@empresa.com"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-tinta mb-1">Teléfono</label>
              <input
                type="text"
                value={form.telefono}
                onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                className="w-full px-3 py-2 border border-ceramica-300 rounded-md text-sm text-mbc focus:outline-none focus:ring-2"
                placeholder="+51 999 999 999"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-tinta mb-2">Prioridad</label>
              <div className="grid grid-cols-3 gap-2">
                {PRIORIDADES.map(p => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => handlePrioridadChange(p.value)}
                    className="py-2 text-sm rounded-md border font-medium transition-colors"
                    style={{
                      backgroundColor: form.prioridad === p.value ? '#0A3A6B' : '#fff',
                      color: form.prioridad === p.value ? '#fff' : '#374151',
                      borderColor: form.prioridad === p.value ? '#0A3A6B' : '#D1D5DB',
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-arena mt-1">
                Determina cada cuántos días debes contactar a esta persona.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-tinta mb-1">Cumpleaños</label>
              <CampoCumple valor={form.cumple} onChange={(v) => setForm({ ...form, cumple: v })} />
            </div>
           
            <div>
            <label className="block text-sm font-medium text-tinta mb-1">
              País
            </label>
            <select
              value={form.pais}
              onChange={(e) => setForm({ ...form, pais: e.target.value })}
              className="w-full px-3 py-2 border border-ceramica-300 rounded-md focus:ring-2 focus:ring-[#0A3A6B] focus:border-transparent"
            >
              <option value="">Seleccionar país</option>
              <option value="Argentina">Argentina</option>
              <option value="Bolivia">Bolivia</option>
              <option value="Brasil">Brasil</option>
              <option value="Chile">Chile</option>
              <option value="Colombia">Colombia</option>
              <option value="Costa Rica">Costa Rica</option>
              <option value="Ecuador">Ecuador</option>
              <option value="El Salvador">El Salvador</option>
              <option value="España">España</option>
              <option value="Estados Unidos">Estados Unidos</option>
              <option value="Guatemala">Guatemala</option>
              <option value="Honduras">Honduras</option>
              <option value="México">México</option>
              <option value="Nicaragua">Nicaragua</option>
              <option value="Panamá">Panamá</option>
              <option value="Paraguay">Paraguay</option>
              <option value="Perú">Perú</option>
              <option value="Portugal">Portugal</option>
              <option value="Puerto Rico">Puerto Rico</option>
              <option value="República Dominicana">República Dominicana</option>
              <option value="Uruguay">Uruguay</option>
              <option value="Venezuela">Venezuela</option>
              <option value="Otro">Otro</option>
            </select>
          </div>
            <div>
              <label className="block text-xs font-medium text-tinta mb-1">
                Próximo contacto *
              </label>
              <input
                type="date"
                required
                value={form.next_touch}
                onChange={(e) => setForm({ ...form, next_touch: e.target.value })}
                className="w-full px-3 py-2 border border-ceramica-300 rounded-md text-sm text-mbc focus:outline-none focus:ring-2"
              />
              {esFechaLejana(form.next_touch, form.prioridad) && (
                <p className="text-xs mt-1" style={{ color: '#9A5400' }}>
                  ⚠ Queda a más del doble de la cadencia de {form.prioridad} ({cadencia(form.prioridad)} días). Revisa que sea la fecha correcta.
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-tinta mb-1">
                Oportunidad activa (opcional)
              </label>
              <input
                type="text"
                value={form.oportunidad}
                onChange={(e) => setForm({ ...form, oportunidad: e.target.value })}
                className="w-full px-3 py-2 border border-ceramica-300 rounded-md text-sm text-mbc focus:outline-none focus:ring-2"
                placeholder="Ej. Migración cloud Q3"
              />
              <p className="text-xs text-arena mt-1">
                Negocio en evaluación. Vacío si no hay nada concreto en juego.
              </p>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-tinta mb-1">
                Notas personales
              </label>
              <textarea
                value={form.notas}
                onChange={(e) => setForm({ ...form, notas: e.target.value })}
                className="w-full px-3 py-2 border border-ceramica-300 rounded-md text-sm text-mbc focus:outline-none focus:ring-2 min-h-[80px] resize-y"
                placeholder="Datos blandos: intereses, hijos, contexto..."
              />
            </div>
          </div>

          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md p-2 mt-4">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 mt-6 pt-4 border-t border-ceramica-300">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-tinta bg-white border border-ceramica-300 rounded-md hover:bg-ceramica"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-white rounded-md hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: '#0A3A6B' }}
            >
              {loading ? 'Guardando...' : 'Guardar contacto'}
            </button>
          </div>
        </form>
    </Ventana>
  );
}