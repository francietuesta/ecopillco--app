import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

export type PickedImage = {
  uri: string;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
};

/**
 * Selector de imágenes que funciona igual en web y en el celular.
 *
 * En web no usamos `expo-image-picker`: su implementación dispara un clic
 * sintético sobre el input y algunos navegadores (Edge) lo bloquean, por lo que
 * el diálogo nunca abre. Aquí creamos el input y llamamos `input.click()` dentro
 * del gesto del usuario, que sí abre el selector.
 */
export async function pickImageFromLibrary({
  source = 'library',
  aspect = [4, 3] as [number, number],
}: {
  source?: 'camera' | 'library';
  aspect?: [number, number];
} = {}): Promise<PickedImage | null> {
  if (Platform.OS !== 'web') {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) throw new Error('Permite el acceso a la cámara para tomar la foto.');
      const result = await ImagePicker.launchCameraAsync({
        quality: 0.45, allowsEditing: true, aspect, mediaTypes: ['images'],
      });
      const asset = result.assets?.[0];
      return result.canceled || !asset
        ? null
        : { uri: asset.uri, mimeType: asset.mimeType ?? undefined, fileName: asset.fileName ?? undefined, fileSize: asset.fileSize ?? undefined };
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) throw new Error('Permite el acceso a tus fotos para elegir la imagen.');
    const result = await ImagePicker.launchImageLibraryAsync({
      quality: 0.7, allowsEditing: true, aspect, mediaTypes: ['images'],
    });
    const asset = result.assets?.[0];
    return result.canceled || !asset
      ? null
      : { uri: asset.uri, mimeType: asset.mimeType ?? undefined, fileName: asset.fileName ?? undefined, fileSize: asset.fileSize ?? undefined };
  }

  return new Promise<PickedImage | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    if (source === 'camera') input.setAttribute('capture', 'environment');
    document.body.appendChild(input);
    const done = (value: PickedImage | null) => {
      try { input.remove(); } catch { /* noop */ }
      resolve(value);
    };
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) { done(null); return; }
      done({
        uri: URL.createObjectURL(file),
        mimeType: file.type,
        fileName: file.name,
        fileSize: file.size,
      });
    };
    input.oncancel = () => done(null);
    input.click();
  });
}
