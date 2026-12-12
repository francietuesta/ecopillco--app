import { createElement } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { Chips, Field } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';

/**
 * Selector de rango de fechas «desde / hasta».
 *
 * En el panel web usa los calendarios nativos del navegador
 * (`<input type="date">`); en la app nativa mantiene los campos de texto con
 * formato AAAA-MM-DD. Incluye atajos para hoy, 7 días, 30 días y el mes actual.
 */
const PRESETS = ['Hoy', '7 días', '30 días', '90 días', 'Este mes', 'Todo'] as const;

const webInputStyle: Record<string, string | number> = {
  width: '100%',
  height: 44,
  borderRadius: 12,
  border: `1px solid ${UI.border}`,
  backgroundColor: UI.input,
  color: UI.ink,
  padding: '0 12px',
  fontSize: 14,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
  outline: 'none',
  colorScheme: 'light',
};

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function today(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function daysAgo(days: number): Date {
  const date = today();
  date.setDate(date.getDate() - days);
  return date;
}

function formatShort(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

function presetRange(label: string): [string, string] {
  const now = today();
  if (label === 'Hoy') return [isoDate(now), isoDate(now)];
  if (label === '7 días') return [isoDate(daysAgo(6)), isoDate(now)];
  if (label === '30 días') return [isoDate(daysAgo(29)), isoDate(now)];
  if (label === '90 días') return [isoDate(daysAgo(89)), isoDate(now)];
  if (label === 'Este mes') {
    return [isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), isoDate(now)];
  }
  return ['', ''];
}

function presetSelected(desde: string, hasta: string): string {
  for (const label of PRESETS) {
    const [from, to] = presetRange(label);
    if (from === desde && to === hasta) return label;
  }
  return '';
}

export function DateRangePicker({ desde, hasta, onChange, label = 'Rango de fechas', hint }: {
  desde: string;
  hasta: string;
  onChange: (desde: string, hasta: string) => void;
  label?: string;
  hint?: string;
}) {
  const isWeb = Platform.OS === 'web';
  const selected = presetSelected(desde, hasta);
  const summary = desde || hasta
    ? [desde ? `desde ${formatShort(desde)}` : '', hasta ? `hasta ${formatShort(hasta)}` : '']
      .filter(Boolean).join(' ')
    : 'Se incluyen todos los registros.';

  const applyPreset = (value: string) => {
    const [from, to] = presetRange(value);
    onChange(from, to);
  };

  return <View style={styles.root}>
    <View style={styles.head}>
      <Text type="smallBold" style={styles.label}>{label}</Text>
      <Text type="small" themeColor="textSecondary">{summary}</Text>
    </View>

    <View style={styles.row}>
      <View style={styles.cell}>
        {isWeb ? <Text type="small" themeColor="textSecondary" style={styles.caption}>Desde</Text> : null}
        {isWeb
          ? createElement('input', {
            type: 'date',
            value: desde,
            max: hasta || undefined,
            'aria-label': 'Fecha desde',
            onChange: (event: { target: { value: string } }) => onChange(event.target.value, hasta),
            style: webInputStyle,
          } as unknown as Record<string, unknown>)
          : <Field label="Desde" placeholder="AAAA-MM-DD" icon="📅" maxLength={10}
            value={desde} onChangeText={(value) => onChange(value, hasta)} />}
      </View>
      <View style={styles.cell}>
        {isWeb ? <Text type="small" themeColor="textSecondary" style={styles.caption}>Hasta</Text> : null}
        {isWeb
          ? createElement('input', {
            type: 'date',
            value: hasta,
            min: desde || undefined,
            'aria-label': 'Fecha hasta',
            onChange: (event: { target: { value: string } }) => onChange(desde, event.target.value),
            style: webInputStyle,
          } as unknown as Record<string, unknown>)
          : <Field label="Hasta" placeholder="AAAA-MM-DD" icon="📅" maxLength={10}
            value={hasta} onChangeText={(value) => onChange(desde, value)} />}
      </View>
    </View>

    <Chips values={[...PRESETS]} value={selected} onChange={applyPreset} />

    {hint ? <Text type="small" themeColor="textSecondary" style={styles.hint}>{hint}</Text> : null}
    {isWeb ? <Text type="small" themeColor="textSecondary" style={styles.hint}>
      Toca el ícono del calendario en cada fecha para elegir el día.
    </Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  head: { gap: 2 },
  label: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { flex: 1, minWidth: 160, gap: 4 },
  caption: { fontSize: 11.5 },
  hint: { fontSize: 11.5, lineHeight: 16 },
});
