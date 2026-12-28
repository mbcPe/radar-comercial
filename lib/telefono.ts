/** Enlaces para llamar o escribir por WhatsApp desde un teléfono guardado. */

/**
 * Número en formato internacional, solo dígitos. Un celular peruano guardado
 * sin código (9 dígitos que empiezan en 9) recibe el 51. Devuelve null si no
 * alcanza para marcar.
 */
export function telefonoInternacional(telefono: string | null | undefined): string | null {
  const digitos = (telefono ?? '').replace(/\D/g, '').replace(/^00/, '');
  if (/^9\d{8}$/.test(digitos)) return `51${digitos}`;
  return digitos.length >= 10 ? digitos : null;
}

export function enlaceLlamada(telefono: string | null | undefined): string | null {
  const n = telefonoInternacional(telefono);
  return n ? `tel:+${n}` : null;
}

export function enlaceWhatsApp(telefono: string | null | undefined, texto?: string): string | null {
  const n = telefonoInternacional(telefono);
  return n ? `https://wa.me/${n}${texto ? `?text=${encodeURIComponent(texto)}` : ''}` : null;
}
