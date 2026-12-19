import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';

export type PickedSpreadsheet = {
  name: string;
  data: ArrayBuffer;
};

export type PickedPdf = {
  uri: string;
  name: string;
  size: number;
  mimeType: string;
};

const SPREADSHEET_ACCEPT = '.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv';
const SPREADSHEET_MIMES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'text/comma-separated-values',
  'application/csv',
  'application/octet-stream',
];

/**
 * Selector de archivos Excel/CSV que funciona en web y en el celular.
 *
 * En web no se usa un expo module sino un `<input type="file">` disparado
 * dentro del gesto del usuario (los navegadores bloquean el clic sintético).
 * En Android/iOS se usa el selector nativo de expo-file-system.
 */
export async function pickSpreadsheetFile(): Promise<PickedSpreadsheet | null> {
  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') {
      throw new Error('No se pudo abrir el selector de archivos.');
    }
    return new Promise<PickedSpreadsheet | null>((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = SPREADSHEET_ACCEPT;
      input.style.display = 'none';
      document.body.appendChild(input);
      const finish = (value: PickedSpreadsheet | null) => {
        try { input.remove(); } catch { /* noop */ }
        resolve(value);
      };
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) { finish(null); return; }
        file.arrayBuffer()
          .then((data) => finish({ name: file.name, data }))
          .catch(() => reject(new Error('No se pudo leer el archivo seleccionado.')));
      };
      input.oncancel = () => finish(null);
      input.click();
    });
  }

  try {
    const result = await File.pickFileAsync({ mimeTypes: SPREADSHEET_MIMES });
    if (result.canceled || !result.result) return null;
    const file = result.result;
    const data = await file.arrayBuffer();
    return { name: file.name || 'padron.xlsx', data };
  } catch (caught) {
    if (caught instanceof Error && /cancel/i.test(caught.message)) return null;
    throw new Error('No se pudo abrir el archivo. Elige un Excel (.xlsx/.xls) o CSV.');
  }
}

const PDF_ACCEPT = '.pdf,application/pdf';
const PDF_MIMES = ['application/pdf'];

/**
 * Selector de PDF que funciona en web y en el celular. En web usa un
 * `<input type="file">` disparado dentro del gesto del usuario; en Android/iOS
 * usa el selector nativo de `expo-file-system` y copia el archivo a la caché
 * para que la subida siempre tenga un `file://` legible.
 */
export async function pickPdfFile(): Promise<PickedPdf | null> {
  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') {
      throw new Error('No se pudo abrir el selector de archivos.');
    }
    return new Promise<PickedPdf | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = PDF_ACCEPT;
      input.style.display = 'none';
      document.body.appendChild(input);
      const finish = (value: PickedPdf | null) => {
        try { input.remove(); } catch { /* noop */ }
        resolve(value);
      };
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) { finish(null); return; }
        finish({
          uri: URL.createObjectURL(file),
          name: file.name || 'documento.pdf',
          size: file.size,
          mimeType: file.type || 'application/pdf',
        });
      };
      input.oncancel = () => finish(null);
      input.click();
    });
  }

  try {
    const result = await File.pickFileAsync({ mimeTypes: PDF_MIMES });
    if (result.canceled || !result.result) return null;
    const file = result.result;
    const name = file.name || 'documento.pdf';
    const size = file.size || 0;
    const mimeType = file.type || 'application/pdf';
    try {
      const cached = new File(Paths.cache, `popup-${Date.now()}.pdf`);
      await file.copy(cached);
      return { uri: cached.uri, name, size: cached.size || size, mimeType };
    } catch {
      return { uri: file.uri, name, size, mimeType };
    }
  } catch (caught) {
    if (caught instanceof Error && /cancel/i.test(caught.message)) return null;
    throw new Error('No se pudo abrir el archivo. Elige un PDF (.pdf).');
  }
}
