/**
 * AES-GCM 256 con WebCrypto. La clave llega en base64 (secreto CORREO_CLAVE).
 * El "dato adicional" no viaja en el texto cifrado, pero debe coincidir al
 * descifrar: así el token de una persona no sirve copiado a la fila de otra.
 */

const texto = new TextEncoder();

function aBytes(b64: string): Uint8Array<ArrayBuffer> {
  const normal = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(normal), (c) => c.charCodeAt(0));
}

/** base64url, apto para cookies y direcciones. */
export function aBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function claveValida(claveB64: string): boolean {
  try {
    return aBytes(claveB64).length === 32;
  } catch {
    return false;
  }
}

function importar(claveB64: string) {
  if (!claveValida(claveB64)) throw new Error('clave_invalida');
  return crypto.subtle.importKey('raw', aBytes(claveB64), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Devuelve "iv.cifrado"; el IV es aleatorio en cada escritura. */
export async function cifrar(claveB64: string, plano: string, datoAdicional: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: texto.encode(datoAdicional) },
    await importar(claveB64),
    texto.encode(plano)
  );
  return `${aBase64Url(iv)}.${aBase64Url(new Uint8Array(cifrado))}`;
}

/** Lanza si el texto fue alterado, la clave cambió o el dato adicional no coincide. */
export async function descifrar(claveB64: string, sobre: string, datoAdicional: string): Promise<string> {
  const [iv, cifrado] = sobre.split('.');
  if (!iv || !cifrado) throw new Error('sobre_invalido');
  const plano = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: aBytes(iv), additionalData: texto.encode(datoAdicional) },
    await importar(claveB64),
    aBytes(cifrado)
  );
  return new TextDecoder().decode(plano);
}
