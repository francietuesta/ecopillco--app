/**
 * Límites de subida de archivos.
 *
 * El control definitivo vive en Supabase Storage (file_size_limit y
 * allowed_mime_types de cada bucket, ver la migración de endurecimiento). Esta
 * capa evita enviar archivos obviamente inválidos y comprueba la firma real del
 * archivo, porque `blob.type` lo elige quien sube y se puede falsificar.
 */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif'] as const;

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

/**
 * Lee los primeros bytes del archivo de forma compatible con web y celular.
 *
 * En el celular `blob` es un `File` de expo-file-system (expone `bytes()`); en
 * la web es un `Blob` del navegador (expone `arrayBuffer()`). No se usa
 * `blob.slice(0, n).arrayBuffer()` porque en React Native `slice()` devuelve un
 * `Blob` que no implementa `arrayBuffer()`, y la detección fallaba siempre.
 */
async function readFirstBytes(blob: Blob, length: number): Promise<Uint8Array | null> {
  try {
    const source = blob as Blob & { bytes?: () => Promise<Uint8Array> };
    if (typeof source.bytes === 'function') {
      return (await source.bytes()).slice(0, length);
    }
    return new Uint8Array(await blob.arrayBuffer()).slice(0, length);
  } catch {
    return null;
  }
}

/** Marcas ("major brands") del contenedor ISO BMFF que indican imagen HEIC/HEIF. */
const HEIF_IMAGE_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'heif', 'mif1', 'msf1']);
/** Marcas del contenedor ISO BMFF que indican AVIF (AV1). */
const AVIF_BRANDS = new Set(['avif', 'avis']);

/** Lee los primeros bytes del archivo y devuelve el tipo real, o null. */
async function sniffImageMime(blob: Blob): Promise<ImageMime | null> {
  const bytes = await readFirstBytes(blob, 16);
  if (!bytes) return null;
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  if (bytes.length >= 6
    && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38
    && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) return 'image/gif';
  // HEIC/HEIF/AVIF: la caja "ftyp" del contenedor ISO BMFF lleva la marca del
  // formato en los bytes 8..11. Cubrimos las variantes que producen iPhone y
  // Android (heic, heif, mif1, avif, …), no solo "heic".
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
    if (HEIF_IMAGE_BRANDS.has(brand)) return 'image/heic';
    if (AVIF_BRANDS.has(brand)) return 'image/heif';
  }
  return null;
}

/**
 * Normaliza alias de MIME que algunos navegadores y cámaras reportan para una
 * misma imagen, para que un JPG/PNG válido nunca se rechace por el `type`.
 */
function normalizeDeclaredMime(value: string): string {
  const v = value.trim().toLowerCase();
  if (v === 'image/jpg' || v === 'image/pjpeg' || v === 'image/jpe' || v === 'image/jpeg_2000') return 'image/jpeg';
  if (v === 'image/x-png') return 'image/png';
  return v;
}

/**
 * Valida tamaño y formato. La firma binaria es la fuente de verdad: en web el
 * `type` del `Blob` lo controla quien sube el archivo y no se puede confiar en
 * él (un texto disfrazado de `image/png` debe rechazarse). Solo en el celular
 * se acepta el `fallbackMime` que entrega el sistema operativo cuando la firma
 * no se pudo reconocer, para no bloquear formatos recientes. Lanza
 * `UnsafeUploadError` con un mensaje para el usuario.
 */
export async function validateImageBlob(blob: Blob, label = 'La imagen', fallbackMime?: string): Promise<ImageMime> {
  if (!blob || !blob.size) {
    throw new UnsafeUploadError(`${label} está vacía. Vuelve a seleccionar el archivo.`);
  }
  if (blob.size > MAX_IMAGE_BYTES) {
    throw new UnsafeUploadError(`${label} pesa ${formatMegabytes(blob.size)}. El máximo permitido es 5 MB.`);
  }
  const detected = await sniffImageMime(blob);
  if (detected) return detected;
  // Solo se confía en el MIME declarado si proviene del sistema operativo
  // (parámetro explícito en Android/iOS), nunca del `type` del Blob web.
  const declared = normalizeDeclaredMime(String(fallbackMime || '').toLowerCase());
  if (declared && (ALLOWED_IMAGE_MIME as readonly string[]).includes(declared)) {
    return declared as ImageMime;
  }
  const preview = await readFirstBytes(blob, 8);
  console.error('[upload] No se reconoce el formato de la imagen', {
    label,
    declaredType: (blob as Blob).type || '(vacío)',
    firstBytesHex: preview ? Array.from(preview).map((byte) => byte.toString(16).padStart(2, '0')).join(' ') : '(ilegible)',
  });
  throw new UnsafeUploadError(`${label} está en un formato no admitido. Usa una foto JPG, PNG o WebP.`);
}

/**
 * Valida un PDF adjunto: tamaño máximo y firma binaria `%PDF-`. Si no se
 * pueden leer los primeros bytes (raro), se acepta el tipo declarado por el
 * sistema operativo.
 */
export async function validatePdfBlob(blob: Blob, label = 'El PDF', fallbackMime?: string): Promise<'application/pdf'> {
  if (!blob || !blob.size) {
    throw new UnsafeUploadError(`${label} está vacío. Vuelve a seleccionar el archivo.`);
  }
  if (blob.size > MAX_PDF_BYTES) {
    throw new UnsafeUploadError(`${label} pesa ${formatMegabytes(blob.size)}. El máximo permitido es 10 MB.`);
  }
  const bytes = await readFirstBytes(blob, 8);
  if (bytes && bytes.length >= 5) {
    const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d;
    if (isPdf) return 'application/pdf';
    throw new UnsafeUploadError(`${label} no parece un PDF válido. Elige un archivo .pdf.`);
  }
  const declared = String(fallbackMime || (blob as Blob).type || '').trim().toLowerCase();
  if (declared === 'application/pdf') return 'application/pdf';
  throw new UnsafeUploadError(`${label} debe ser un archivo PDF (.pdf).`);
}

/** Extensión segura para el MIME real detectado. */
export function extensionForMime(mime: string): 'jpg' | 'png' | 'webp' | 'heic' | 'gif' {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/gif') return 'gif';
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
