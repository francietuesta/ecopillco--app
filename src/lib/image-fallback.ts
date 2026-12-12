import { isRemoteImage } from '@/lib/remote-image';

/**
 * Convierte una imagen local (blob:/file:) en un data URL comprimido para
 * guardarlo dentro del propio registro cuando Supabase Storage no está
 * disponible o rechaza la subida.
 *
 * En la web del panel administrativo se redimensiona a un máximo de 1400 px y
 * se recompone en JPEG para no guardar fotos de varios megabytes en una fila.
 * En un dispositivo sin API de navegador devuelve null y se conserva el
 * comportamiento anterior de Guardar sin imagen.
 */
export async function localImageDataUrl(uri: string): Promise<string | null> {
  if (isRemoteImage(uri)) return uri;
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) return null;
    if (typeof document === 'undefined' || typeof FileReader === 'undefined') return null;

    const createBitmap = (globalThis as {
      createImageBitmap?: (source: Blob) => Promise<ImageBitmap>;
    }).createImageBitmap;

    if (createBitmap) {
      try {
        const bitmap = await createBitmap(blob);
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        if (context) {
          context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/jpeg', 0.72);
        }
      } catch {
        // Si el navegador no puede decodificar el archivo, se intenta el lector base64.
      }
    }

    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
