import { View, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { UI } from '@/constants/theme';

export function ReportFilters({ 
  onDateChange, 
  onSectorChange, 
  onTipoChange, 
  dateRange, 
  sector, 
  tipo,
  setDateRange, 
  setSector, 
  setTipo 
}: {
  onDateChange: () => void;
  onSectorChange: () => void;
  onTipoChange: () => void;
  dateRange?: string;
  sector?: string;
  tipo?: string;
  setDateRange: (value: string) => void;
  setSector: (value: string) => void;
  setTipo: (value: string) => void;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.filterRow}>
        <View style={styles.filterGroup}>
          <Text style={styles.filterLabel}>Rango de Fechas</Text>
          <View style={styles.pickerContainer}>
            <Text style={styles.pickerText}>{dateRange || 'Todo el período'}</Text>
            <TouchableOpacity style={styles.pickerArrow} onPress={() => onDateChange()}>
              <Text style={styles.arrow}>▼</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.filterGroup}>
          <Text style={styles.filterLabel}>Sector/Ruta</Text>
          <View style={styles.pickerContainer}>
            <Text style={styles.pickerText}>{sector || 'Todos'}</Text>
            <TouchableOpacity style={styles.pickerArrow} onPress={() => onSectorChange()}>
              <Text style={styles.arrow}>▼</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.filterGroup}>
          <Text style={styles.filterLabel}>Tipo de Informe</Text>
          <View style={styles.pickerContainer}>
            <Text style={styles.pickerText}>{tipo || 'Resumen General'}</Text>
            <TouchableOpacity style={styles.pickerArrow} onPress={() => onTipoChange()}>
              <Text style={styles.arrow}>▼</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity style={styles.generateBtn} onPress={() => console.log('Generar reporte')}>
          <Text style={styles.generateText}>Generar Reporte</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.exportBtn} onPress={() => console.log('Exportar')}>
          <Text style={styles.exportText}>Exportar</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, backgroundColor: UI.surface, borderRadius: 16, marginBottom: 12 },
  filterRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  filterGroup: { flex: 1, minWidth: 0 },
  filterLabel: { fontSize: 12, color: UI.muted, marginBottom: 4, fontWeight: '500' },
  pickerContainer: {
    backgroundColor: UI.input,
    borderWidth: 1,
    borderColor: UI.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pickerText: { fontSize: 14, color: UI.ink },
  pickerArrow: { alignSelf: 'flex-end', paddingVertical: 4, paddingHorizontal: 8 },
  arrow: { color: UI.muted, fontSize: 10, marginLeft: 4 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  generateBtn: {
    flex: 1,
    backgroundColor: UI.primary,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  generateText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  exportBtn: {
    flex: 1,
    backgroundColor: UI.surface,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: UI.primary,
    borderRadius: 12,
    alignItems: 'center',
  },
  exportText: { color: UI.primary, fontWeight: '700', fontSize: 14 },
});