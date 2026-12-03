import { Image, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { Badge, Card } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import type { DriverIncident } from '@/lib/driver-incidents';
import { formatRequestDate, supportCategory, supportStatus } from '@/lib/support-requests';

/** Incidente reportado por el equipo de recolección, visible para el vecino. */
export function DriverIncidentCard({ incident, compact = false }: { incident: DriverIncident; compact?: boolean }) {
  const category = supportCategory(incident.categoria);
  const status = supportStatus(incident.estado);
  return <Card style={styles.card}>
    <View style={styles.head}>
      <View style={styles.icon}><Text style={styles.emoji}>{category.icon}</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text type="smallBold">{category.label}</Text>
        <Text type="small" themeColor="textSecondary" numberOfLines={1}>
          {formatRequestDate(incident.createdAt)} · {incident.nombre}
        </Text>
      </View>
      <Badge tone={status.tone}>{status.label}</Badge>
    </View>

    <Text type="small" style={styles.message} numberOfLines={compact ? 2 : undefined}>
      {incident.mensaje}
    </Text>

    {!compact && incident.imagenUrl
      ? <Image source={{ uri: incident.imagenUrl }} style={styles.photo}
        accessibilityLabel="Foto del incidente reportado" resizeMode="cover" />
      : null}

    {!compact && incident.latitud !== null && incident.longitud !== null
      ? <Text type="small" themeColor="textSecondary">
        📍 Coordenadas: {incident.latitud.toFixed(5)}, {incident.longitud.toFixed(5)}
      </Text>
      : null}

    {!compact && incident.respuesta
      ? <View style={styles.reply}>
        <Text type="smallBold" style={styles.replyTitle}>Respuesta municipal</Text>
        <Text type="small" style={styles.replyText}>{incident.respuesta}</Text>
      </View>
      : null}
  </Card>;
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: UI.tint },
  emoji: { fontSize: 19, lineHeight: 25 },
  message: { color: UI.ink, fontSize: 13, lineHeight: 19 },
  photo: { width: '100%', maxWidth: 360, aspectRatio: 4 / 3, borderRadius: 14, backgroundColor: '#E6EBF3' },
  reply: { gap: 3, backgroundColor: UI.tint, borderRadius: 12, padding: 11 },
  replyTitle: { color: UI.primaryDark, fontSize: 12 },
  replyText: { color: UI.primaryDark, fontSize: 12.5, lineHeight: 18 },
});
