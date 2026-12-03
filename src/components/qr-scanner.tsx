import { useState } from 'react';
import { Linking, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton } from '@/components/ui/app-ui';

type Props = {
  visible: boolean;
  onClose: () => void;
  onScanned: (value: string) => void;
  title?: string;
};

/**
 * Full-screen QR reader for the driver app. It only reads QR codes and stops
 * after the first valid read, so a single scan cannot fire several times.
 */
export function QrScannerModal({ visible, onClose, onScanned, title = 'Escanear QR del DNI' }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);
  const [mountError, setMountError] = useState('');

  const handleScan = (result: BarcodeScanningResult) => {
    if (locked || !result.data?.trim()) return;
    setLocked(true);
    onScanned(result.data);
  };

  const requestAccess = async () => {
    if (permission?.canAskAgain === false && Platform.OS !== 'web') {
      await Linking.openSettings().catch(() => undefined);
      return;
    }
    await requestPermission().catch(() => undefined);
  };

  return <Modal visible={visible} animationType="slide" presentationStyle="fullScreen"
    onShow={() => { setLocked(false); setMountError(''); }} onRequestClose={onClose}>
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>Apunta la cámara al QR del DNI del vecino.</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar escáner" hitSlop={10}
          onPress={onClose} style={({ pressed }) => [styles.close, pressed && { opacity: 0.7 }]}>
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
      </View>

      {permission?.granted ? <View style={styles.cameraWrap}>
        <CameraView style={StyleSheet.absoluteFill} facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr', 'pdf417'] }}
          onBarcodeScanned={locked ? undefined : handleScan}
          onMountError={(event) => setMountError(event.message)} />
        <View pointerEvents="none" style={styles.frame}>
          <View style={[styles.corner, styles.cornerTopLeft]} />
          <View style={[styles.corner, styles.cornerTopRight]} />
          <View style={[styles.corner, styles.cornerBottomLeft]} />
          <View style={[styles.corner, styles.cornerBottomRight]} />
        </View>
        {locked ? <View pointerEvents="none" style={styles.lockedBadge}>
          <Text style={styles.lockedText}>✓ Código leído</Text>
        </View> : null}
        {mountError ? <View style={styles.errorBox}>
          <Text style={styles.errorText}>{mountError}</Text>
          <Text style={styles.errorHint}>Si la cámara no abre, escribe el DNI manualmente.</Text>
        </View> : null}
      </View> : <View style={styles.permissionBox}>
        <View style={styles.permissionIcon}><Text style={styles.permissionEmoji}>▣</Text></View>
        <Text style={styles.permissionTitle}>
          {permission === null ? 'Preparando la cámara…' : 'Permiso de cámara'}
        </Text>
        <Text style={styles.permissionText}>
          Necesitamos la cámara para leer el QR del DNI del vecino y comprobar que figura en el padrón.
          También puedes escribir los 8 dígitos manualmente desde el formulario.
        </Text>
        {permission && !permission.granted ? <AppButton icon="📷"
          title={permission.canAskAgain || Platform.OS === 'web' ? 'Permitir cámara' : 'Abrir ajustes del teléfono'}
          onPress={() => void requestAccess()} /> : null}
      </View>}

      <View style={styles.footer}>
        <AppButton variant="secondary" title="Escribir el DNI manualmente" onPress={onClose} />
        <Text style={styles.footerHint}>El DNI tiene 8 dígitos y debe figurar en el padrón de segregación.</Text>
      </View>
    </SafeAreaView>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B1420' },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 14 },
  title: { color: '#FFFFFF', fontSize: 21, lineHeight: 27, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { color: 'rgba(255,255,255,0.72)', fontSize: 12.5, lineHeight: 18, fontWeight: '600' },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#FFFFFF', fontSize: 16, lineHeight: 22, fontWeight: '800' },
  cameraWrap: { flex: 1, marginHorizontal: 16, borderRadius: 24, overflow: 'hidden', backgroundColor: '#000000' },
  frame: { position: 'absolute', top: '22%', left: '14%', right: '14%', bottom: '22%' },
  corner: { position: 'absolute', width: 34, height: 34, borderColor: '#FFFFFF', borderWidth: 3 },
  cornerTopLeft: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 12 },
  cornerTopRight: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 12 },
  cornerBottomLeft: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 12 },
  cornerBottomRight: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 12 },
  lockedBadge: { position: 'absolute', alignSelf: 'center', bottom: 24, borderRadius: 999, backgroundColor: 'rgba(16,185,129,0.92)', paddingHorizontal: 16, paddingVertical: 9 },
  lockedText: { color: '#FFFFFF', fontSize: 13, lineHeight: 18, fontWeight: '800' },
  errorBox: { position: 'absolute', left: 16, right: 16, bottom: 16, backgroundColor: 'rgba(17,24,39,0.9)', borderRadius: 14, padding: 12, gap: 3 },
  errorText: { color: '#FCA5A5', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  errorHint: { color: 'rgba(255,255,255,0.8)', fontSize: 11, lineHeight: 16 },
  permissionBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 28 },
  permissionIcon: { width: 76, height: 76, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  permissionEmoji: { color: '#FFFFFF', fontSize: 34, lineHeight: 42 },
  permissionTitle: { color: '#FFFFFF', fontSize: 20, lineHeight: 26, fontWeight: '800', textAlign: 'center' },
  permissionText: { color: 'rgba(255,255,255,0.72)', fontSize: 13, lineHeight: 19, textAlign: 'center', maxWidth: 340 },
  footer: { padding: 18, gap: 8 },
  footerHint: { color: 'rgba(255,255,255,0.55)', fontSize: 11, lineHeight: 16, textAlign: 'center' },
});
