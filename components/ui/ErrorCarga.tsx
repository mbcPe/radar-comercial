/** Aviso cuando una pantalla no pudo leer sus datos: evita mostrar un vacío que parece "no hay nada". */
export default function ErrorCarga({
  titulo,
  detalle,
  onReintentar,
}: {
  titulo: string;
  detalle: string;
  onReintentar: () => void;
}) {
  return (
    <div className="p-4 sm:p-6">
      <div className="rounded-md p-4 text-sm" style={{ backgroundColor: '#FBEBEB', color: '#A62222' }} role="alert">
        <p className="font-medium">{titulo}</p>
        <p className="mt-1">Es una falla de lectura: no se borró nada de lo registrado. Reintenta y, si continúa, avisa al administrador.</p>
        <p className="mt-1 break-words text-xs">Detalle: {detalle}</p>
        <button
          type="button"
          onClick={onReintentar}
          className="mt-3 min-h-11 rounded-md border bg-white px-4 text-sm font-medium"
          style={{ borderColor: '#A62222' }}
        >
          Reintentar
        </button>
      </div>
    </div>
  );
}
