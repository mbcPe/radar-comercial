'use client';

/** Negocios: propuestas, contratos y proyectos ganados. */

import Ganados from '@/components/negocios/Ganados';
import ListaContratos from '@/components/negocios/ListaContratos';
import ListaPropuestas from '@/components/negocios/ListaPropuestas';
import { useVista } from '@/lib/historial';
import { MODO_D1, MODO_DEMO } from '@/lib/modoDemo';

const PESTANAS = [
  { id: 'propuestas', label: 'Propuestas' },
  { id: 'contratos', label: 'Contratos' },
  { id: 'ganados', label: 'Ganados' },
] as const;
type Pestana = (typeof PESTANAS)[number]['id'];

export default function NegociosPage() {
  const [pestana, setPestana] = useVista<Pestana>('negocios.pestana', 'propuestas');

  // Propuestas y contratos solo existen en la versión Cloudflare (y en la demo)
  if (!MODO_D1 && !MODO_DEMO) return <Ganados />;

  // Flechas izquierda y derecha cambian de pestaña
  function conTeclado(e: React.KeyboardEvent, i: number) {
    const paso = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!paso) return;
    e.preventDefault();
    const destino = PESTANAS[(i + paso + PESTANAS.length) % PESTANAS.length].id;
    setPestana(destino);
    document.getElementById(`pestana-${destino}`)?.focus();
  }

  return (
    <div>
      <div role="tablist" aria-label="Negocios" className="flex border-b border-ceramica-300 px-4 pt-2 sm:px-6">
        {PESTANAS.map((p, i) => {
          const activa = pestana === p.id;
          return (
            <button
              key={p.id}
              id={`pestana-${p.id}`}
              type="button"
              role="tab"
              aria-selected={activa}
              aria-controls="panel-negocios"
              tabIndex={activa ? 0 : -1}
              onClick={() => setPestana(p.id)}
              onKeyDown={(e) => conTeclado(e, i)}
              className={`-mb-px min-h-11 flex-1 border-b-[3px] px-3 text-sm sm:flex-none sm:px-5 ${
                activa ? 'border-acento font-semibold text-mbc' : 'border-transparent text-tinta hover:text-mbc'
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id="panel-negocios" aria-labelledby={`pestana-${pestana}`}>
        {pestana === 'propuestas' && <ListaPropuestas />}
        {pestana === 'contratos' && <ListaContratos />}
        {pestana === 'ganados' && <Ganados />}
      </div>
    </div>
  );
}
