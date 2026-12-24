import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as Location from 'expo-location';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Field, Notice, SectionTitle } from '@/components/ui/app-ui';
import { CollectionMap } from '@/components/collection-map';
import { LocationPicker } from '@/components/location-picker';
import { type Coordinate, isCoordinate } from '@/lib/georeferencing';
import { clearHomeAddress, homeCoordinate, homeRoute, loadHomeAddress, saveHomeAddress, type HomeAddress } from '@/lib/home-address';
import { sendTestTruckAlert } from '@/lib/local-truck-alerts';
import { useSession } from '@/lib/session';
import { goToLogin } from '@/lib/auth-gate';
import { useAppRoutes } from '@/hooks/use-app-routes';
import { UI } from '@/constants/theme';

export default function CitizenMapScreen() {
  const { profile } = useSession();
  // Sincroniza el catálogo dinámico de rutas para asignar el domicilio correcto.
  useAppRoutes();
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [locating, setLocating] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [home, setHome] = useState<HomeAddress | null>(null);
  const [homeLabel, setHomeLabel] = useState('');
  const [editingHome, setEditingHome] = useState(false);
  const [homeBusy, setHomeBusy] = useState(false);
  const [homeError, setHomeError] = useState('');
  const [homeSuccess, setHomeSuccess] = useState('');
  const [testingAlert, setTestingAlert] = useState(false);
  const selected = lat.trim() && lng.trim() ? { latitude: Number(lat.replace(',', '.')), longitude: Number(lng.replace(',', '.')) } : null;
  const select = (coord: Coordinate) => { setLat(coord.latitude.toFixed(6)); setLng(coord.longitude.toFixed(6)); setHomeError(''); };
  const homeRouteInfo = home ? homeRoute(home) : null;
  useEffect(() => {
    if (!profile?.id) return;
    let active = true;
    void loadHomeAddress(profile.id).then((value) => {
      if (!active) return;
      setHome(value);
      setHomeLabel(value?.label ?? '');
      setEditingHome(!value);
    });
    return () => { active = false; };
  }, [profile?.id]);
  const saveHome = async () => {
    if (!profile?.id) { goToLogin('register'); return; }
    if (!selected || !isCoordinate(selected)) { setHomeError('Marca tu punto en el mapa o usa tu ubicación actual.'); return; }
    setHomeBusy(true); setHomeError(''); setHomeSuccess('');
    try {
      const saved = await saveHomeAddress(profile.id, homeLabel, selected);
      setHome(saved); setHomeLabel(saved.label); setEditingHome(false);
      setHomeSuccess('Guardamos tu ubicación. El camión ya está asignado a ese punto de recolección.');
      setLat(''); setLng('');
    } catch {
      setHomeError('No pudimos guardar tu ubicación. Inténtalo otra vez.');
    } finally { setHomeBusy(false); }
  };
  const removeHome = async () => {
    if (!profile?.id) return;
    setHomeBusy(true); setHomeError(''); setHomeSuccess('');
    try {
      await clearHomeAddress(profile.id);
      setHome(null); setHomeLabel(''); setEditingHome(true); setLat(''); setLng('');
    } catch {
      setHomeError('No pudimos quitar tu ubicación. Inténtalo otra vez.');
    } finally { setHomeBusy(false); }
  };
  const locate = async () => {
    setLocating(true); setHomeError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') throw new Error('Permite el acceso a tu ubicación o marca el punto tocando el mapa.');
      select((await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords);
    } catch (e) { setHomeError(e instanceof Error ? e.message : 'No pudimos obtener tu ubicación.'); }
    finally { setLocating(false); }
  };
  const testTruckAlert = async () => {
    if (!home) return;
    setTestingAlert(true);
    setHomeError('');
    setHomeSuccess('');
    const ok = await sendTestTruckAlert(home, profile?.id);
    setTestingAlert(false);
    if (ok) setHomeSuccess('Aviso de prueba enviado. Debe sonar y aparecer en el centro de notificaciones.');
    else setHomeError('No pudimos mostrar el aviso. Revisa que las notificaciones estén permitidas para EcoPillco en los ajustes del teléfono.');
  };
  return <AppScreen title="Mi domicilio" subtitle="Tu punto de recolección de residuos">
    {!profile ? <Notice>Estás explorando como invitado. Puedes marcar tu punto en el mapa; para guardarlo te pediremos iniciar sesión.</Notice> : null}
    <SectionTitle action={home ? <Badge tone="green" dot>Definido</Badge> : <Badge tone="gray">Sin definir</Badge>}>Mi punto de recolección</SectionTitle>
    <Card>
      {home && homeRouteInfo && !editingHome ? <>
        <View style={styles.homeRow}>
          <View style={styles.homeIcon}><Text style={styles.homeEmoji}>🏠</Text></View>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Text type="smallBold">{home.label}</Text>
            <Text type="small" themeColor="textSecondary">{home.latitude.toFixed(5)}, {home.longitude.toFixed(5)}</Text>
          </View>
        </View>
        <View style={styles.homeRoute}>
          <Text style={styles.homeRouteLabel}>TU CAMIÓN DE RECOLECCIÓN</Text>
          <Text type="smallBold">{homeRouteInfo.name} · {homeRouteInfo.truck}</Text>
          <Text type="small" themeColor="textSecondary">{homeRouteInfo.schedule} · {homeRouteInfo.days}</Text>
          <Text type="small" themeColor="textSecondary">{homeRouteInfo.streets}</Text>
        </View>
        <AppButton icon="🔔" title="Probar aviso de camión" variant="secondary"
          loading={testingAlert} disabled={homeBusy || testingAlert} onPress={() => void testTruckAlert()} />
        <Text type="small" themeColor="textSecondary">
          Al abrir la app programamos avisos con sonido: cuando el camión esté a 15, 10 y 5 minutos de tu domicilio, cuando llegue y para calificar el servicio 1 y 5 minutos después de que se haya ido. Puedes bloquear o cerrar la app: el teléfono los mostrará igual.
        </Text>
        <AppButton icon="✏️" title="Actualizar ubicación" variant="secondary" disabled={homeBusy}
          onPress={() => {
            select({ latitude: home.latitude, longitude: home.longitude });
            setEditingHome(true); setHomeError(''); setHomeSuccess('');
          }} />
        <AppButton icon="🗑️" title="Quitar mi ubicación" variant="danger" disabled={homeBusy} onPress={() => void removeHome()} />
      </> : <>
        <View style={styles.intro}>
          <View style={styles.introIcon}><Text style={styles.introEmoji}>🏠</Text></View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text type="subtitle">¿Dónde recogemos tus residuos?</Text>
            <Text type="small" themeColor="textSecondary">Marca tu casa o el punto de recojo una sola vez y verás qué camión llega y a qué hora.</Text>
          </View>
        </View>
        <Field label="Dirección o referencia" icon="🏠" placeholder="Ej. Jr. Los Álamos 145, Cayhuayna"
          value={homeLabel} onChangeText={setHomeLabel} editable={!homeBusy} maxLength={120} />
        <Pressable accessibilityRole="button" accessibilityLabel="Marcar mi punto en el mapa"
          accessibilityHint="Abre el mapa para elegir el punto exacto con el chinche"
          onPress={() => { setHomeError(''); setPickerOpen(true); }}
          style={({ pressed }) => [styles.locationBox, pressed && styles.pressed]}>
          <Text style={styles.locationIcon}>📌</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text type="smallBold">{selected && isCoordinate(selected) ? 'Punto elegido para tu recolección' : 'Aún no marcas tu punto'}</Text>
            <Text type="small" themeColor="textSecondary">
              {selected && isCoordinate(selected) ? `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}` : 'Toca aquí para marcar el punto exacto, aunque no estés en ese lugar.'}
            </Text>
          </View>
          <Text style={styles.locationAction}>{selected && isCoordinate(selected) ? 'Cambiar' : 'Marcar'}</Text>
        </Pressable>
        <AppButton icon="📍" title={locating ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual'} variant="secondary"
          loading={locating} disabled={homeBusy} onPress={() => void locate()} />
        <AppButton icon="🏠" title="Guardar mi ubicación" loading={homeBusy} disabled={locating} onPress={() => void saveHome()} />
        {home ? <AppButton title="Cancelar" variant="outline" disabled={homeBusy}
          onPress={() => { setEditingHome(false); setHomeError(''); }} /> : null}
      </>}
      {homeError ? <Notice error>{homeError}</Notice> : null}
      {homeSuccess ? <Notice success>{homeSuccess}</Notice> : null}
    </Card>

    <SectionTitle action={<Badge tone="gray" dot>Mapa limpio</Badge>}>Toca el mapa para ubicar</SectionTitle>
    <View style={styles.cleanMap}>
      <CollectionMap chrome="full" selected={isCoordinate(selected) ? selected : null} onSelect={select}
        viewportKey="ubicar-mi-punto" />
    </View>
    <Text type="small" themeColor="textSecondary" style={styles.help}>
      Toca cualquier lugar del mapa para colocar el chinche; no necesitas estar físicamente en ese punto.
    </Text>

    <LocationPicker key={pickerOpen ? 'abierto' : 'cerrado'} visible={pickerOpen} value={isCoordinate(selected) ? selected : null}
      home={home ? homeCoordinate(home) : null}
      onClose={() => setPickerOpen(false)}
      onConfirm={(coordinate) => { select(coordinate); setPickerOpen(false); }} />
  </AppScreen>;
}

const styles = StyleSheet.create({
  intro: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  introIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  introEmoji: { fontSize: 23, lineHeight: 29 },
  locationBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12 },
  locationIcon: { fontSize: 20, lineHeight: 26 },
  locationAction: { color: UI.primaryDark, fontSize: 11.5, lineHeight: 16, fontWeight: '800' },
  cleanMap: { height: 340, borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: UI.border, backgroundColor: '#E9EFF7' },
  homeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  homeIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  homeEmoji: { fontSize: 23, lineHeight: 29 },
  homeRoute: { gap: 3, backgroundColor: UI.input, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: UI.border },
  homeRouteLabel: { color: UI.muted, fontSize: 10, lineHeight: 14, fontWeight: '800', letterSpacing: 1.1 },
  help: { fontSize: 11, lineHeight: 16 },
  pressed: { opacity: 0.85 },
});
