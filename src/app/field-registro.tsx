import { useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Chips, Field, Notice } from '@/components/ui/app-ui';
import { useSession } from '@/lib/session';

export default function FieldRegistrationScreen() {
  const { profile } = useSession();
  const [type, setType] = useState('Plástico');
  const [weight, setWeight] = useState('');
  const [sector, setSector] = useState('Pillcomarca Centro');
  const [observation, setObservation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const submit = async () => {
    const kg = Number(weight.replace(',', '.'));
    if (!sector.trim() || !Number.isFinite(kg) || kg <= 0) { setError('Ingresa un sector y un peso válido mayor a cero.'); return; }
    setBusy(true); setError(''); setSaved(false);
    try {
      const key = 'ecopillco:field-drafts';
      const previous = JSON.parse(await AsyncStorage.getItem(key) || '[]');
      const drafts = Array.isArray(previous) ? previous : [];
      await AsyncStorage.setItem(key, JSON.stringify([...drafts, { type, kg, sector: sector.trim(), observation: observation.trim(), operator: profile?.name, createdAt: new Date().toISOString() }]));
      setSaved(true); setWeight(''); setObservation('');
    } catch { setError('No pudimos guardar el borrador en este dispositivo. Inténtalo de nuevo.'); }
    finally { setBusy(false); }
  };
  return <AppScreen title="Registro de campo" subtitle="Pesaje y clasificación de residuos">
    <Card><Badge>Control operativo</Badge><Text type="title">Cada kilo{ '\n' }hace la diferencia.</Text><Text themeColor="textSecondary" type="small">Prepara el registro de los materiales recolectados durante tu jornada.</Text></Card>
    <Card>
      <Field label="Sector de recolección" placeholder="Nombre de la zona" value={sector} onChangeText={setSector} editable={!busy} />
      <Text type="smallBold">Tipo de residuo</Text><Chips values={['Plástico', 'Papel y Cartón', 'Vidrio', 'Metales', 'Orgánicos']} value={type} onChange={setType} />
      <Field label="Peso registrado (kg)" placeholder="Ej. 125.5" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} editable={!busy} />
      <Field label="Observaciones (opcional)" placeholder="Agrega detalles del recojo…" multiline value={observation} onChangeText={setObservation} editable={!busy} maxLength={600} />
      <Notice>Este formulario guarda borradores locales en tu dispositivo. Todavía no está conectado a una tabla de registros de campo.</Notice>
      {error ? <Notice error>{error}</Notice> : null}{saved && <Notice>✓ Borrador guardado en este dispositivo.</Notice>}
      <AppButton title="Guardar borrador local" loading={busy} onPress={() => void submit()} />
    </Card>
  </AppScreen>;
}
