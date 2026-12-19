import { Linking, Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';

/** Nombre seguro para mostrar y guardar el PDF adjunto de un pop-up. */
export function campaignPdfFileName(name: string | null | undefined, url: string | null | undefined): string {
  let fallback = '';
  if (url) {
    try {
      fallback = decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
    } catch {
      fallback = '';
    }
  }
  const raw = (name || '').trim() || fallback || 'documento.pdf';
  const cleaned = raw.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) || 'documento.pdf';
  return /\.pdf$/i.test(cleaned) ? cleaned : `${cleaned}.pdf`;
}

function withDownloadParam(url: string, fileName: string): string {
  const base = url.split('#')[0];
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}download=${encodeURIComponent(fileName)}`;
}

/**
 * Abre el PDF para verlo. En web la vista previa se muestra en un iframe
 * dentro del pop-up; en Android/iOS se descarga a caché y se abre con el
 * visor nativo de documentos (ACTION_VIEW / Quick Look).
 */
export async function previewCampaignPdf(url: string, name?: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  const fileName = campaignPdfFileName(name, url);
  try {
    const target = new File(Paths.cache, `preview-${Date.now()}-${fileName}`);
    const file = await File.downloadFileAsync(url, target);
    if (await File.canPreview(file)) {
      await File.preview(file, { title: fileName.replace(/\.pdf$/i, ''), mimeType: 'application/pdf' });
      return;
    }
    await Linking.openURL(url);
  } catch {
    await Linking.openURL(url);
  }
}

export type PdfDownloadResult = 'saved' | 'opened' | 'cancelled';

/**
 * Descarga el PDF completo. En web se descarga como archivo; en Android se
 * pide la carpeta de destino (por defecto Descargas) y se guarda una copia
 * completa; en iOS u otros se abre la URL de descarga en el navegador.
 */
export async function downloadCampaignPdf(url: string, name?: string | null): Promise<PdfDownloadResult> {
  const fileName = campaignPdfFileName(name, url);
  if (Platform.OS === 'web') {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      link.rel = 'noopener';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
      return 'saved';
    } catch {
      if (typeof window !== 'undefined') {
        window.open(withDownloadParam(url, fileName), '_blank', 'noopener,noreferrer');
      }
      return 'opened';
    }
  }

  if (Platform.OS === 'android') {
    try {
      const temp = new File(Paths.cache, `descarga-${Date.now()}-${fileName}`);
      const file = await File.downloadFileAsync(url, temp);
      const permissions = await StorageAccessFramework.requestDirectoryPermissionsAsync(
        StorageAccessFramework.getUriForDirectoryInRoot('Download'),
      );
      if (!permissions.granted) {
        try { file.delete(); } catch { /* noop */ }
        return 'cancelled';
      }
      const destination = await StorageAccessFramework.createFileAsync(
        permissions.directoryUri, fileName, 'application/pdf',
      );
      const base64 = await file.base64();
      await StorageAccessFramework.writeAsStringAsync(destination, base64, { encoding: 'base64' });
      try { file.delete(); } catch { /* noop */ }
      return 'saved';
    } catch {
      await Linking.openURL(withDownloadParam(url, fileName));
      return 'opened';
    }
  }

  await Linking.openURL(withDownloadParam(url, fileName));
  return 'opened';
}
