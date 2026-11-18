import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, Badge, Card, Chips, EmptyState, Notice, SectionTitle } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { DEMO_ROUTES } from '@/lib/georeferencing';

export default function ScheduleScreen() {
  const [route, setRoute] = useState('Todas');
  const visible = DEMO_ROUTES.filter((item) => route === 'Todas' || item.name === route);
  return <AppScreen title="Horarios de recojo" subtitle="Encuentra el horario de tu zona">
    <Notice>Horarios simulados del Módulo 1. No son un cronograma oficial de la municipalidad.</Notice>
    <SectionTitle>Elige tu ruta</SectionTitle>
    <Chips values={['Todas', ...DEMO_ROUTES.map((item) => item.name)]} value={route} onChange={setRoute} />

    {visible.length ? visible.map((item) => <Card key={item.id}>
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: `${item.color}18` }]}>
          <Text style={styles.iconText}>🗓️</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text type="subtitle">{item.name}</Text>
          <Text type="small" themeColor="textSecondary">{item.sector}</Text>
        </View>
        <View style={[styles.colorDot, { backgroundColor: item.color }]} />
      </View>

      <View style={styles.scheduleRow}>
        <Text style={styles.clock}>🕒</Text>
        <View style={{ flex: 1 }}>
          <Text type="smallBold">{item.schedule}</Text>
          <Text type="small" themeColor="textSecondary">Horario de paso aproximado</Text>
        </View>
        <Badge tone="gray">{item.truck}</Badge>
      </View>

      <View style={styles.days}>
        {item.days.split('·').map((day) => <View key={day} style={styles.dayPill}>
          <Text style={styles.dayText}>{day.trim()}</Text>
        </View>)}
      </View>

      <View style={styles.streetRow}>
        <Text style={styles.streetIcon}>📍</Text>
        <Text type="small" themeColor="textSecondary" style={{ flex: 1 }}>{item.streets}</Text>
      </View>
      <Badge tone="gray" dot>Recolección simulada</Badge>
    </Card>) : <EmptyState title="Sin rutas para este filtro" description="Elige otra ruta o muestra todas para ver el cronograma completo." />}

    <Text type="small" themeColor="textSecondary" style={styles.footnote}>
      Cronograma de referencia. Revisa los avisos municipales ante feriados o cambios del servicio.
    </Text>
  </AppScreen>;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 22, lineHeight: 28 },
  colorDot: { width: 10, height: 10, borderRadius: 5 },
  scheduleRow: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: UI.tint, borderRadius: 16, padding: 12 },
  clock: { fontSize: 20, lineHeight: 26 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dayPill: { backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  dayText: { color: '#3F5C4C', fontSize: 10.5, lineHeight: 15, fontWeight: '700' },
  streetRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  streetIcon: { fontSize: 14, lineHeight: 20 },
  footnote: { textAlign: 'center', fontSize: 11, lineHeight: 16, paddingHorizontal: 8 },
});
