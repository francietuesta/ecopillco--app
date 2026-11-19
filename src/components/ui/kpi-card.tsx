import { View, Text, StyleSheet, Badge } from 'react-native';
import { UI } from '@/constants/theme';

export function KpiCard({ value, label, icon, status, trend }: { value: string | number; label: string; icon: string; status?: 'good' | 'warning' | 'critical'; trend?: 'up' | 'down' | 'neutral' }) {
  const statusColor = {
    good: '#10B981',
    warning: '#F59E0B',
    critical: '#EF4444',
  }[status] || UI.primary;

  const trendIcon = {
    up: '📈',
    down: '📉',
    neutral: '•',
  }[trend] || '•';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.icon}><Text>{icon}</Text></Text>
        <Text style={styles.label}>{label}</Text>
      </View>
      <View style={styles.valueContainer}>
        <Text style={styles.value}>{typeof value === 'number' ? value.toLocaleString() : value}</Text>
        <Text style={styles.subtitle}>{trendIcon}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: UI.surface,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#0C3A23',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
    minHeight: 100,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: UI.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
  },
  icon: { color: UI.muted, fontSize: 20 },
  label: { fontSize: 12, color: UI.muted, fontWeight: '500' },
  valueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  value: { fontSize: 24, fontWeight: '800', color: UI.ink },
  subtitle: { fontSize: 11, color: UI.muted },
});