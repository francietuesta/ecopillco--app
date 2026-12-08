/**
 * Límites de subida de archivos.
 *
 * El control definitivo vive en Supabase Storage (file_size_limit y
 * allowed_mime_types de cada bucket, ver la migración de endurecimiento). Esta
 * capa evita enviar archivos obviamente inválidos y comprueba la firma real del
 * archivo, porque `blob.type` lo elige quien sube y se puede falsificar.
 */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] as const;

type ImageMime = (typeof ALLOWED_IMAGE_MIME)[number];

export class UnsafeUploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeUploadError';
  }
}

function formatMegabytes(bytes: number): string {
  return `${Math.max(0.1, bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Lee los primeros bytes del archivo y devuelve el tipo real, o null. */
async function sniffImageMime(blob: Blob): Promise<ImageMime | null> {
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  } catch {
    return null;
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  if (bytes.length >= 12
    && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
    && ((bytes[8] === 0x68 && bytes[9] === 0x65 && bytes[10] === 0x69 && bytes[11] === 0x63)
      || (bytes[8] === 0x68 && bytes[9] === 0x65 && bytes[10] === 0x69 && bytes[11] === 0x78)
      || (bytes[8] === 0x6d && bytes[9] === 0x69 && bytes[10] === 0x66 && bytes[11] === 0x31))) return 'image/heic';
  return null;
}

/**
 * Valida tamaño, tipo declarado y firma binaria. Devuelve el MIME real que debe
 * enviarse a Storage. Lanza `UnsafeUploadError` con un mensaje para el usuario.
 */
export async function validateImageBlob(blob: Blob, label = 'La imagen'): Promise<ImageMime> {
  if (!blob || !blob.size) {
    throw new UnsafeUploadError(`${label} está vacía. Vuelve a seleccionar el archivo.`);
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new UnsafeUploadError(`${label} pesa ${formatMegabytes(blob.size)}. El máximo permitido es 5 MB.`);
  }
  const declared = (blob.type || '').toLowerCase();
  if (declared && !(ALLOWED_IMAGE_MIME as readonly string[]).includes(declared)) {
    throw new UnsafeUploadError(`${label} debe ser JPG, PNG o WebP.`);
  }
  const detected = await sniffImageMime(blob);
  if (!detected) {
    throw new UnsafeUploadError(`${label} no es una imagen válida (JPG, PNG o WebP).`);
  }
  return detected;
}

/** Extensión segura para el MIME real detectado. */
export function extensionForMime(mime: string): 'jpg' | 'png' | 'webp' | 'heic' {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime.includes('heic') || mime.includes('heif')) return 'heic';
  return 'jpg';
}

/**
 * Nombre de archivo aleatorio y acotado. Se usa junto a la carpeta del usuario
 * autenticado para que nadie pueda sobrescribir archivos de otra persona.
 */
export function safeUploadName(userId: string, extension: string, prefix = ''): string {
  const id = String(userId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'anon';
  const random = Math.random().toString(36).slice(2, 10);
  return `${id}/${prefix}${Date.now()}-${random}.${extension}`;
}
