import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import * as Location from 'expo-location';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, EmptyState, Field, Notice, SectionTitle } from '@/components/ui/app-ui';
import { FleetMap } from '@/components/fleet-map';
import { type Coordinate, isCoordinate } from '@/lib/georeferencing';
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
  const selected = lat.trim() && lng.trim() ? { latitude: Number(lat.replace(',', '.')), longitude: Number(lng.replace(',', '.')) } : null;
  const select = (coord: Coordinate) => { setLat(coord.latitude.toFixed(6)); setLng(coord.longitude.toFixed(6)); setSuccess(false); };
  const locate = async () => {
    setLocating(true); setError('');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') throw new Error('Permite el acceso a tu ubicación o ingresa las coordenadas manualmente.');
      select((await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords);
    } catch (e) { setError(e instanceof Error ? e.message : 'No pudimos obtener tu ubicación.'); }
    finally { setLocating(false); }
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
  return <AppScreen title="Reportes vecinales" subtitle="Una mejor ciudad empieza contigo">
    <FleetMap reports={reports} selected={isCoordinate(selected) ? selected : null} onSelect={select} />
    <Card><Badge>Nuevo reporte · envío real</Badge><Text type="subtitle">¿Algo necesita atención?</Text><Text type="small" themeColor="textSecondary">Toca el mapa para ubicar el problema y cuéntanos qué sucede. La selección funciona en web y Android. Este reporte se guardará en Supabase; las rutas y camiones son simulados.</Text>
      <AppButton title="⌖  Usar mi ubicación" secondary loading={locating} disabled={busy} onPress={() => void locate()} />
      <View style={{ gap: 12 }}><Field label="Latitud" placeholder="Ej. -9.9615" value={lat} onChangeText={setLat} keyboardType="numbers-and-punctuation" editable={!busy} />
        <Field label="Longitud" placeholder="Ej. -76.2442" value={lng} onChangeText={setLng} keyboardType="numbers-and-punctuation" editable={!busy} /></View>
      <Field label="Descripción del problema" multiline placeholder="Indica qué ocurre y una referencia del lugar…" maxLength={600} value={description} onChangeText={setDescription} editable={!busy} />
      {error ? <Notice error>{error}</Notice> : null}{success && <Notice>✓ Tu reporte fue enviado. Gracias por cuidar tu comunidad.</Notice>}
      <AppButton title="Enviar reporte  →" loading={busy} disabled={locating} onPress={() => void submit()} />
    </Card>
    <SectionTitle>Reportes de la comunidad</SectionTitle>
    {loading ? <ActivityIndicator color={UI.primary} /> : loadError ? <><Notice error>No pudimos cargar los reportes. Inténtalo nuevamente.</Notice><AppButton secondary title="Volver a cargar" onPress={load} /></> : reports.length ? reports.map((r) => <Card key={r.id}><Badge tone={r.estado === 'pendiente' ? 'amber' : 'green'}>{r.estado.replace(/_/g, ' ')}</Badge><Text type="smallBold">{r.descripcion}</Text></Card>) : <EmptyState title="Sin reportes disponibles" description="Los reportes que puedas consultar aparecerán aquí." />}
  </AppScreen>;
}
