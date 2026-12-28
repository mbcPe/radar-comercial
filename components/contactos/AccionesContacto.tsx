import { cx } from '@/components/ui/kit';
import { enlaceLlamada, enlaceWhatsApp } from '@/lib/telefono';

/**
 * Contactar a la persona con un toque. Sin teléfono ofrece el correo y, si se
 * puede, completar el número. Usar un enlace no registra nada: `onUsado` deja
 * a la pantalla preguntar por el registro cuando la persona vuelve.
 */
export default function AccionesContacto({
  nombre,
  telefono,
  email,
  onUsado,
  onAgregarTelefono,
  className,
}: {
  nombre: string;
  telefono?: string | null;
  email?: string | null;
  onUsado?: () => void;
  onAgregarTelefono?: () => void;
  className?: string;
}) {
  const llamada = enlaceLlamada(telefono);
  const whatsapp = enlaceWhatsApp(telefono);
  const clase = 'btn-ghost flex-1 whitespace-nowrap px-3 py-2 text-xs @md:flex-none';

  if (!llamada && !email && !onAgregarTelefono) return null;

  return (
    <div className={cx('flex flex-wrap gap-2', className)}>
      {llamada && whatsapp ? (
        <>
          <a href={llamada} onClick={onUsado} aria-label={`Llamar a ${nombre}`} className={clase}>
            Llamar
          </a>
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onUsado}
            aria-label={`Escribir por WhatsApp a ${nombre}`}
            className={clase}
          >
            WhatsApp
          </a>
        </>
      ) : (
        <>
          {email && (
            <a href={`mailto:${email}`} onClick={onUsado} aria-label={`Escribir un correo a ${nombre}`} className={clase}>
              Correo
            </a>
          )}
          {onAgregarTelefono && (
            <button type="button" onClick={onAgregarTelefono} aria-label={`Agregar el teléfono de ${nombre}`} className={clase}>
              Agregar teléfono
            </button>
          )}
        </>
      )}
    </div>
  );
}
