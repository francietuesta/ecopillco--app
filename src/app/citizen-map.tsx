import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Location from 'expo-location';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, EmptyState, Field, Notice, SectionTitle } from '@/components/ui/app-ui';
import { FleetMap } from '@/components/fleet-map';
import { type Coordinate, isCoordinate } from '@/lib/georeferencing';
import { clearHomeAddress, homeCoordinate, homeRoute, loadHomeAddress, saveHomeAddress, type HomeAddress } from '@/lib/home-address';
import { sendTestTruckAlert } from '@/lib/local-truck-alerts';
import { createReport, fetchReports } from '@/lib/reports';
import { useSession } from '@/lib/session';
import { UI } from '@/constants/theme';
import { useRemoteData } from '@/hooks/use-remote-data';

export default function CitizenMapScreen() {
  const { profile } = useSession();
  const { data: reports, loading, error: loadError, refresh: load } = useRemoteData(fetchReports, []);
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [home, setHome] = useState<HomeAddress | null>(null);
  const [homeLabel, setHomeLabel] = useState('');
  const [editingHome, setEditingHome] = useState(false);
  const [homeBusy, setHomeBusy] = useState(false);
  const [homeError, setHomeError] = useState('');
  const [homeSuccess, setHomeSuccess] = useState('');
  const [testingAlert, setTestingAlert] = useState(false);
  const selected = lat.trim() && lng.trim() ? { latitude: Number(lat.replace(',', '.')), longitude: Number(lng.replace(',', '.')) } : null;
  const select = (coord: Coordinate) => { setLat(coord.latitude.toFixed(6)); setLng(coord.longitude.toFixed(6)); setSuccess(false); };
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
    if (!profile?.id) { setHomeError('Tu sesión expiró. Vuelve a iniciar sesión.'); return; }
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
      setHome(null); setHomeLabel(''); setEditingHome(true);
    } catch {
      setHomeError('No pudimos quitar tu ubicación. Inténtalo otra vez.');
    } finally { setHomeBusy(false); }
  };
  const locate = async () => {
    setLocating(true); setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') throw new Error('Permite el acceso a tu ubicación o ingresa las coordenadas manualmente.');
      select((await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords);
    } catch (e) { setError(e instanceof Error ? e.message : 'No pudimos obtener tu ubicación.'); }
    finally { setLocating(false); }
  };
  const testTruckAlert = async () => {
    if (!home) return;
    setTestingAlert(true);
    setHomeError('');
    setHomeSuccess('');
    const ok = await sendTestTruckAlert(home);
    setTestingAlert(false);
    if (ok) setHomeSuccess('Aviso de prueba enviado. Debe sonar y aparecer en el centro de notificaciones.');
    else setHomeError('No pudimos mostrar el aviso. Revisa que las notificaciones estén permitidas para EcoPillco en los ajustes del teléfono.');
  };
  const submit = async () => {
    const latitude = Number(lat.replace(',', '.')); const longitude = Number(lng.replace(',', '.'));
    if (!lat.trim() || !lng.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      setError('Selecciona una ubicación válida antes de enviar tu reporte.'); return;
    }
    if (description.trim().length < 10) { setError('Describe el problema con al menos 10 caracteres.'); return; }
    setBusy(true); setError('');
    try {
      if (!profile) throw new Error('Tu sesión expiró. Vuelve a iniciar sesión para enviar el reporte.');
      await createReport(description, { latitude, longitude }, profile.id);
      setSuccess(true); setDescription(''); void load();
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo enviar el reporte. Tus datos siguen aquí para volver a intentarlo.'); }
    finally { setBusy(false); }
  };
  return <AppScreen title="Mi domicilio y reportes" subtitle="Tu punto de recolección y reportes vecinales">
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
          Mientras la app esté abierta programaremos un aviso con sonido para cuando el camión esté a 5 minutos de tu domicilio. Puedes cerrar la app: el teléfono lo mostrará igual.
        </Text>
        <AppButton icon="✏️" title="Actualizar ubicación" variant="secondary" disabled={homeBusy}
          onPress={() => { setEditingHome(true); setHomeError(''); setHomeSuccess(''); }} />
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
        <View style={styles.locationBox}>
          <Text style={styles.locationIcon}>📌</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text type="smallBold">{selected && isCoordinate(selected) ? 'Punto elegido para tu recolección' : 'Aún no marcas tu punto'}</Text>
            <Text type="small" themeColor="textSecondary">
              {selected && isCoordinate(selected) ? `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}` : 'Toca el mapa o usa tu ubicación actual.'}
            </Text>
          </View>
        </View>
        <AppButton icon="📍" title={locating ? 'Obteniendo ubicación…' : 'Usar mi ubicación actual'} variant="secondary"
          loading={locating} disabled={homeBusy} onPress={() => void locate()} />
        <AppButton icon="🏠" title="Guardar mi ubicación" loading={homeBusy} disabled={locating} onPress={() => void saveHome()} />
        {home ? <AppButton title="Cancelar" variant="outline" disabled={homeBusy}
          onPress={() => { setEditingHome(false); setHomeError(''); }} /> : null}
      </>}
      {homeError ? <Notice error>{homeError}</Notice> : null}
      {homeSuccess ? <Notice success>{homeSuccess}</Notice> : null}
    </Card>

    <SectionTitle action={<Badge tone="gray" dot>Mapa real</Badge>}>Toca el mapa para ubicar</SectionTitle>
    <FleetMap reports={reports} selected={isCoordinate(selected) ? selected : null} onSelect={select}
      home={home ? homeCoordinate(home) : null} />
    <AppButton icon="🗺️" title="Abrir mapa en pantalla completa" variant="secondary"
      onPress={() => router.push({ pathname: '/citizen-live-map', params: homeRouteInfo ? { routeId: homeRouteInfo.id } : {} })} />

    <Card>
      <View style={styles.intro}>
        <View style={styles.introIcon}><Text style={styles.introEmoji}>📣</Text></View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text type="subtitle">¿Algo necesita atención?</Text>
          <Text type="small" themeColor="textSecondary">Tu reporte llega al equipo de limpieza y aparece en el mapa de la comunidad.</Text>
        </View>
      </View>

      <View style={styles.stepHead}>
        <View style={styles.stepNumber}><Text style={styles.stepNumberText}>1</Text></View>
        <Text type="smallBold" style={styles.stepTitle}>Ubica el punto</Text>
        {selected && isCoordinate(selected) ? <Badge tone="green" dot>Seleccionado</Badge> : <Badge tone="gray">Pendiente</Badge>}
      </View>
      <View style={styles.locationBox}>
        <Text style={styles.locationIcon}>📌</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text type="smallBold">{selected && isCoordinate(selected) ? 'Punto marcado en el mapa' : 'Aún no eliges un punto'}</Text>
          <Text type="small" themeColor="textSecondary">
            {selected && isCoordinate(selected) ? `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}` : 'Toca el mapa o usa tu ubicación actual.'}
          </Text>
        </View>
      </View>
      <AppButton icon="📍" title={locating ? 'Obteniendo ubicación…' : 'Usar mi ubicación'} variant="secondary" loading={locating} disabled={busy} onPress={() => void locate()} />
      <View style={styles.coords}>
        <View style={{ flex: 1 }}><Field label="Latitud" placeholder="Ej. -9.9615" value={lat} onChangeText={setLat} keyboardType="numbers-and-punctuation" editable={!busy} /></View>
        <View style={{ flex: 1 }}><Field label="Longitud" placeholder="Ej. -76.2442" value={lng} onChangeText={setLng} keyboardType="numbers-and-punctuation" editable={!busy} /></View>
      </View>

      <View style={styles.stepHead}>
        <View style={styles.stepNumber}><Text style={styles.stepNumberText}>2</Text></View>
        <Text type="smallBold" style={styles.stepTitle}>Describe el problema</Text>
      </View>
      <Field placeholder="Indica qué ocurre y una referencia del lugar…" multiline maxLength={600}
        value={description} onChangeText={setDescription} editable={!busy} />
      <Text type="small" themeColor="textSecondary" style={styles.counter}>{description.length}/600 caracteres · mínimo 10</Text>

      {error ? <Notice error>{error}</Notice> : null}
      {success && <Notice success>Tu reporte fue enviado. Gracias por cuidar tu comunidad.</Notice>}
      <AppButton icon="→" title="Enviar reporte" loading={busy} disabled={locating} onPress={() => void submit()} />
      <Text type="small" themeColor="textSecondary" style={styles.help}>
        El reporte se guarda en Supabase. Las rutas y camiones del mapa se muestran como referencia del servicio.
      </Text>
    </Card>

    <SectionTitle action={<Badge tone="gray" dot>{reports.length}</Badge>}>Reportes de la comunidad</SectionTitle>
    {loading ? <ActivityIndicator color={UI.primary} /> : loadError ? <>
      <Notice error>No pudimos cargar los reportes. Inténtalo nuevamente.</Notice>
      <AppButton variant="secondary" title="Volver a cargar" onPress={load} />
    </> : reports.length ? reports.map((r) => <Card key={r.id} style={styles.reportCard}>
      <View style={styles.reportRow}>
        <View style={[styles.reportIcon, { backgroundColor: (r.estado || 'pendiente') === 'pendiente' ? '#FEF0DE' : UI.tint }]}>
          <Text style={styles.reportEmoji}>{(r.estado || 'pendiente') === 'pendiente' ? '⏳' : '✅'}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Badge tone={r.estado === 'pendiente' ? 'amber' : 'green'} dot>{r.estado || 'pendiente'}</Badge>
          <Text type="smallBold">{r.descripcion}</Text>
          <Text type="small" themeColor="textSecondary">
            {Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lng))
              ? `📍 ${Number(r.lat).toFixed(5)}, ${Number(r.lng).toFixed(5)}`
              : 'Sin coordenadas registradas'}
          </Text>
        </View>
      </View>
    </Card>) : <EmptyState title="Sin reportes disponibles" description="Los reportes que puedas consultar aparecerán aquí." icon="🗺️" />}
  </AppScreen>;
}

const styles = StyleSheet.create({
  intro: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  introIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  introEmoji: { fontSize: 23, lineHeight: 29 },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  stepNumber: { width: 24, height: 24, borderRadius: 12, backgroundColor: UI.primary, alignItems: 'center', justifyContent: 'center' },
  stepNumberText: { color: '#FFFFFF', fontSize: 12, lineHeight: 16, fontWeight: '800' },
  stepTitle: { flex: 1 },
  locationBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12 },
  locationIcon: { fontSize: 20, lineHeight: 26 },
  homeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  homeIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  homeEmoji: { fontSize: 23, lineHeight: 29 },
  homeRoute: { gap: 3, backgroundColor: UI.input, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: UI.border },
  homeRouteLabel: { color: UI.muted, fontSize: 10, lineHeight: 14, fontWeight: '800', letterSpacing: 1.1 },
  coords: { flexDirection: 'row', gap: 10 },
  counter: { fontSize: 11, textAlign: 'right' },
  help: { fontSize: 11, lineHeight: 16 },
  reportCard: { padding: 14 },
  reportRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  reportIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  reportEmoji: { fontSize: 20, lineHeight: 26 },
});
