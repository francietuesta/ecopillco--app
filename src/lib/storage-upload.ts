import { Platform } from 'react-native';
import { File, UploadType } from 'expo-file-system';
import { supabase, supabaseAnonKey, supabaseUrl } from '@/lib/supabase';
import { extensionForMime, validateImageBlob } from '@/lib/upload-guard';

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

function encodePath(path: string): string {
  return path.split('/').map((part) => encodeURIComponent(part)).join('/');
}

async function bearerToken(): Promise<string> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || supabaseAnonKey;
  } catch {
    return supabaseAnonKey;
  }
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
 * En web se usa el `Blob` del navegador con el cliente de Supabase. En
 * Android/iOS se usa `expo-file-system`: `fetch("file://…")` no lee archivos
 * locales en React Native, por eso las fotos se perdían de forma silenciosa y
 * nunca llegaban al panel. Devuelve la URL pública o `null` si falla.
 */
export async function uploadImage({
  uri, bucket, label = 'La imagen', upsert = false, path,
}: UploadImageOptions): Promise<string | null> {
  if (/^https?:\/\//i.test(uri)) return uri;
  try {
    if (Platform.OS === 'web') {
      const response = await fetch(uri);
      const blob = await compressWebImage(await response.blob());
      const mime = await validateImageBlob(blob, label);
      const objectPath = path(extensionForMime(mime));
      const storage = supabase.storage.from(bucket);
      const { error } = await storage.upload(objectPath, blob, { contentType: mime, upsert });
      if (error) {
        console.error('No se pudo subir la imagen a Supabase Storage', { bucket, objectPath, message: error.message });
        return null;
      }
      return storage.getPublicUrl(objectPath).data.publicUrl;
    }

    const token = await bearerToken();
    const file = new File(uri);
    const mime = await validateImageBlob(file, label);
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
      },
    });
    if (result.status < 200 || result.status >= 300) {
      console.error('No se pudo subir la imagen a Supabase Storage', { bucket, objectPath, status: result.status, body: result.body });
      return null;
    }
    return `${supabaseUrl}/storage/v1/object/public/${bucket}/${encodePath(objectPath)}`;
  } catch (error) {
    console.error('No se pudo preparar la imagen para Supabase Storage', error);
    return null;
  }
}
