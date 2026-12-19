import { Platform } from 'react-native';
import { File, UploadType } from 'expo-file-system';
import { supabase, supabaseAnonKey, supabaseUrl } from '@/lib/supabase';
import { extensionForMime, UnsafeUploadError, validateImageBlob, validatePdfBlob } from '@/lib/upload-guard';

export type UploadImageOptions = {
  /** URI local (`file://`, `content://`, `blob:`) o `data:` de la imagen. */
  uri: string;
  /** Bucket público de Supabase Storage. */
  bucket: string;
  /** Nombre visible en los mensajes de validación. */
  label?: string;
  upsert?: boolean;
  /** Ruta dentro del bucket; recibe la extensión real detectada. */
  path: (extension: string) => string;
};

/** La sesión venció y no se pudo renovar: hay que volver a iniciar sesión. */
export class UploadSessionError extends Error {
  constructor() {
    super('Tu sesión expiró. Cierra sesión, vuelve a entrar y sube el archivo otra vez.');
    this.name = 'UploadSessionError';
  }
}

export type UploadFailure = {
  bucket: string;
  status?: number | string;
  detail: string;
};

/**
 * Último fallo de subida registrado. `uploadImage` devuelve `null` (para que los
 * flujos con cola local no pierdan datos), así que las pantallas que sí deben
 * avisar al usuario leen esta razón para mostrar el motivo real en lugar del
 * mensaje genérico.
 */
let lastUploadFailure: UploadFailure | null = null;

export function getLastUploadFailure(): UploadFailure | null {
  return lastUploadFailure;
}

/** Motivo legible del último fallo, o null si no hubo fallo. */
export function describeLastUploadFailure(): string | null {
  const failure = lastUploadFailure;
  if (!failure) return null;
  const code = failure.status != null ? `HTTP ${failure.status}` : 'error de red o de lectura';
  return failure.detail ? `${code}: ${failure.detail}` : code;
}

function encodePath(path: string): string {
  return path.split('/').map((part) => encodeURIComponent(part)).join('/');
}

function isSessionError(message: string, status?: number | string): boolean {
  const code = typeof status === 'string' ? Number(status) : status;
  return code === 401 || code === 403 || /exp claim|jwt|unauthorized|invalid.*token/i.test(message);
}

/** Extrae el mensaje legible del cuerpo (JSON o texto) que devuelve Supabase. */
function readableSupabaseError(raw: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  try {
    const parsed = JSON.parse(value) as { message?: string; error?: string };
    return (parsed.message || parsed.error || value).trim();
  } catch {
    return value;
  }
}

/**
 * Devuelve un token válido. Si el token venció, intenta renovarlo con el
 * refresh token. Si el refresh también falló, cierra la sesión local y lanza
 * un error claro para que la interfaz pida volver a iniciar sesión.
 * Sin sesión (solicitudes anónimas) usa la clave pública.
 */
async function ensureAccessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const current = (await supabase.auth.getSession()).data.session;
  if (!current) return supabaseAnonKey;
  if (current.access_token && current.expires_at && current.expires_at > now + 30) {
    return current.access_token;
  }
  try {
    const refreshed = await supabase.auth.refreshSession();
    const token = refreshed.data.session?.access_token;
    if (!refreshed.error && token) return token;
  } catch {
    // Se maneja abajo: sesión expirada sin refresh válido.
  }
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  throw new UploadSessionError();
}

/**
 * Reduce y recomprime la imagen en el navegador. Muchas fotos de celular pesan
 * más de 5 MB y el bucket las rechaza; al pasarlas a JPEG de 1600 px entran
 * siempre y se ven bien.
 */
async function compressWebImage(blob: Blob): Promise<Blob> {
  const createBitmap = (globalThis as {
    createImageBitmap?: (source: Blob) => Promise<ImageBitmap>;
  }).createImageBitmap;
  if (typeof document === 'undefined' || !createBitmap) return blob;
  try {
    const bitmap = await createBitmap(blob);
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return blob;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const compressed = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/jpeg', 0.82);
    });
    return compressed && compressed.size < blob.size ? compressed : blob;
  } catch {
    return blob;
  }
}

/**
 * Sube una imagen local a un bucket público de Supabase Storage.
 *
 * Es el único helper de subida del proyecto: lo usan el dashboard, la app
 * ciudadana y la app del conductor. Renueva la sesión antes de subir, así un
 * token vencido no vuelve a romper el flujo con un error genérico.
 *
 * En web se usa el `Blob` del navegador con el cliente de Supabase. En
 * Android/iOS se usa `expo-file-system`: `fetch("file://…")` no lee archivos
 * locales en React Native.
 */
export async function uploadImage({
  uri, bucket, label = 'La imagen', upsert = false, path,
}: UploadImageOptions): Promise<string | null> {
  if (/^https?:\/\//i.test(uri)) return uri;
  lastUploadFailure = null;
  try {
    if (Platform.OS === 'web') {
      const token = await ensureAccessToken();
      const response = await fetch(uri);
      const blob = await compressWebImage(await response.blob());
      const mime = await validateImageBlob(blob, label);
      const objectPath = path(extensionForMime(mime));
      const storage = supabase.storage.from(bucket);
      const { error } = await storage.upload(objectPath, blob, {
        contentType: mime,
        upsert,
        // Si la sesión se renovó, o si no hay sesión, este encabezado evita que
        // el cliente envíe un token viejo incrustado.
        headers: { Authorization: `Bearer ${token}` },
      });
      if (error) {
        console.error('No se pudo subir la imagen a Supabase Storage', {
          bucket, objectPath, message: error.message, statusCode: error.statusCode,
        });
        lastUploadFailure = {
          bucket, status: error.statusCode, detail: readableSupabaseError(error.message),
        };
        if (isSessionError(error.message || '', error.statusCode)) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
          throw new UploadSessionError();
        }
        return null;
      }
      return storage.getPublicUrl(objectPath).data.publicUrl;
    }

    const token = await ensureAccessToken();
    const file = new File(uri);
    // En el celular, si la firma binaria no se reconoce, se admite el tipo que
    // declara el sistema operativo (no lo elige el usuario) para no rechazar
    // fotos en formatos recientes (HEIF/AVIF).
    const mime = await validateImageBlob(file, label, file.type || undefined);
    const objectPath = path(extensionForMime(mime));
    const result = await file.upload(`${supabaseUrl}/storage/v1/object/${bucket}/${encodePath(objectPath)}`, {
      httpMethod: 'POST',
      uploadType: UploadType.BINARY_CONTENT,
      mimeType: mime,
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
        'cache-control': 'max-age=3600',
        'x-upsert': upsert ? 'true' : 'false',
        // `mimeType` de expo-file-system se ignora en subidas BINARY_CONTENT (el
        // Content-Type no se agrega solo). Sin este encabezado Supabase recibe
        // application/octet-stream y rechaza la imagen contra allowed_mime_types.
        'Content-Type': mime,
      },
    });
    if (result.status < 200 || result.status >= 300) {
      console.error('No se pudo subir la imagen a Supabase Storage', {
        bucket, objectPath, status: result.status, body: result.body,
      });
      lastUploadFailure = {
        bucket, status: result.status, detail: readableSupabaseError(result.body),
      };
      if (isSessionError(result.body || '', result.status)) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
        throw new UploadSessionError();
      }
      return null;
    }
    return `${supabaseUrl}/storage/v1/object/public/${bucket}/${encodePath(objectPath)}`;
  } catch (error) {
    if (error instanceof UploadSessionError || error instanceof UnsafeUploadError) throw error;
    console.error('No se pudo preparar la imagen para Supabase Storage', error);
    lastUploadFailure = {
      bucket, detail: error instanceof Error ? error.message : String(error),
    };
    return null;
  }
}

export type UploadPdfOptions = {
  /** URI local (`file://`, `content://`, `blob:`) del PDF seleccionado. */
  uri: string;
  /** Bucket público de Supabase Storage. */
  bucket: string;
  /** Nombre visible en los mensajes de validación. */
  label?: string;
  upsert?: boolean;
  /** Ruta dentro del bucket; recibe la extensión real detectada. */
  path: (extension: string) => string;
};

/**
 * Sube un PDF a un bucket público de Supabase Storage. Igual que `uploadImage`,
 * renueva la sesión antes de subir y usa el `Blob` en web o `expo-file-system`
 * en Android/iOS. A diferencia de las imágenes, un PDF no se puede incrustar
 * como data URL, así que si falla la subida devuelve `null`.
 */
export async function uploadPdf({
  uri, bucket, label = 'El PDF', upsert = false, path,
}: UploadPdfOptions): Promise<string | null> {
  if (/^https?:\/\//i.test(uri)) return uri;
  lastUploadFailure = null;
  try {
    if (Platform.OS === 'web') {
      const token = await ensureAccessToken();
      const response = await fetch(uri);
      const blob = await response.blob();
      const mime = await validatePdfBlob(blob, label, blob.type);
      const objectPath = path('pdf');
      const storage = supabase.storage.from(bucket);
      const { error } = await storage.upload(objectPath, blob, {
        contentType: mime,
        upsert,
        headers: { Authorization: `Bearer ${token}` },
      });
      if (error) {
        console.error('No se pudo subir el PDF a Supabase Storage', {
          bucket, objectPath, message: error.message, statusCode: error.statusCode,
        });
        lastUploadFailure = {
          bucket, status: error.statusCode, detail: readableSupabaseError(error.message),
        };
        if (isSessionError(error.message || '', error.statusCode)) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
          throw new UploadSessionError();
        }
        return null;
      }
      return storage.getPublicUrl(objectPath).data.publicUrl;
    }

    const token = await ensureAccessToken();
    const file = new File(uri);
    const mime = await validatePdfBlob(file, label, file.type || undefined);
    const objectPath = path('pdf');
    const result = await file.upload(`${supabaseUrl}/storage/v1/object/${bucket}/${encodePath(objectPath)}`, {
      httpMethod: 'POST',
      uploadType: UploadType.BINARY_CONTENT,
      mimeType: mime,
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
        'cache-control': 'max-age=3600',
        'x-upsert': upsert ? 'true' : 'false',
        'Content-Type': mime,
      },
    });
    if (result.status < 200 || result.status >= 300) {
      console.error('No se pudo subir el PDF a Supabase Storage', {
        bucket, objectPath, status: result.status, body: result.body,
      });
      lastUploadFailure = {
        bucket, status: result.status, detail: readableSupabaseError(result.body),
      };
      if (isSessionError(result.body || '', result.status)) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
        throw new UploadSessionError();
      }
      return null;
    }
    return `${supabaseUrl}/storage/v1/object/public/${bucket}/${encodePath(objectPath)}`;
  } catch (error) {
    if (error instanceof UploadSessionError || error instanceof UnsafeUploadError) throw error;
    console.error('No se pudo preparar el PDF para Supabase Storage', error);
    lastUploadFailure = {
      bucket, detail: error instanceof Error ? error.message : String(error),
    };
    return null;
  }
}
