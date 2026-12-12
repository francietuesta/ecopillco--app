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
 * Sube una imagen local a un bucket público de Supabase Storage.
 *
 * En web se usa el `Blob` del navegador. En Android/iOS se usa
 * `expo-file-system`: `fetch("file://…")` no lee archivos locales en React
 * Native, por eso las fotos se perdían de forma silenciosa y nunca llegaban al
 * panel. Devuelve la URL pública o `null` si la subida no se pudo completar.
 */
export async function uploadImage({
  uri, bucket, label = 'La imagen', upsert = false, path,
}: UploadImageOptions): Promise<string | null> {
  if (/^https?:\/\//i.test(uri)) return uri;
  try {
    const token = await bearerToken();
    const headers: Record<string, string> = {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${token}`,
      'cache-control': 'max-age=3600',
      'x-upsert': upsert ? 'true' : 'false',
    };

    let mime: string;
    let objectPath: string;

    if (Platform.OS === 'web') {
      const response = await fetch(uri);
      const blob = await response.blob();
      mime = await validateImageBlob(blob, label);
      objectPath = path(extensionForMime(mime));
      const result = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${encodePath(objectPath)}`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': mime },
        body: blob,
      });
      if (!result.ok) return null;
    } else {
      const file = new File(uri);
      mime = await validateImageBlob(file, label);
      objectPath = path(extensionForMime(mime));
      const result = await file.upload(`${supabaseUrl}/storage/v1/object/${bucket}/${encodePath(objectPath)}`, {
        httpMethod: 'POST',
        uploadType: UploadType.BINARY_CONTENT,
        mimeType: mime,
        headers,
      });
      if (result.status < 200 || result.status >= 300) return null;
    }

    return `${supabaseUrl}/storage/v1/object/public/${bucket}/${encodePath(objectPath)}`;
  } catch {
    return null;
  }
}
