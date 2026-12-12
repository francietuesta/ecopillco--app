import { useState } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { isRemoteImage } from '@/lib/remote-image';

/**
 * Imagen remota con degradación segura: si la URL no es pública o falla la
 * descarga, no se renderiza el recuadro gris del `Image`.
 */
export function RemoteImage({ uri, style, accessibilityLabel, resizeMode = 'cover' }: {
  uri?: string | null;
  style?: StyleProp<ImageStyle>;
  accessibilityLabel?: string;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'repeat' | 'center';
}) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  if (!isRemoteImage(uri) || failedUri === uri) return null;
  return <Image source={{ uri }} style={style} accessibilityLabel={accessibilityLabel}
    resizeMode={resizeMode} onError={() => setFailedUri(uri)} />;
}
