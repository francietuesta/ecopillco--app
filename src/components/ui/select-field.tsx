import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { SearchBar } from '@/components/ui/app-ui';
import { cardShadow, UI } from '@/constants/theme';

/**
 * Selector de una sola opción con el mismo aspecto que los campos de texto.
 * Abre una hoja con la lista y una búsqueda cuando hay muchas opciones, algo
 * necesario para los distritos del Perú.
 */
export function SelectField({ label, icon = '📍', placeholder = 'Selecciona una opción', value, options, onChange, disabled = false, hint }: {
  label: string;
  icon?: string;
  placeholder?: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  disabled?: boolean;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) => option.toLowerCase().includes(needle));
  }, [options, query]);

  const openMenu = () => {
    setQuery('');
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const choose = (option: string) => {
    onChange(option);
    close();
  };

  return <View style={styles.field}>
    <Text type="smallBold" style={styles.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityHint={`Abre la lista para elegir ${label.toLowerCase()}`}
      accessibilityState={{ disabled }} disabled={disabled}
      onPress={openMenu}
      style={({ pressed }) => [styles.row, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.icon}>{icon}</Text>
      <Text numberOfLines={1} style={[styles.value, !value && styles.placeholder]}>{value || placeholder}</Text>
      <Text style={styles.chevron}>▾</Text>
    </Pressable>
    {hint ? <Text type="small" style={styles.hint}>{hint}</Text> : null}

    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar la lista" style={StyleSheet.absoluteFill}
          onPress={close} />
        <View accessibilityViewIsModal style={styles.menu}>
          <View style={styles.head}>
            <Text type="subtitle" numberOfLines={1} style={styles.headTitle}>{label}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar la lista" hitSlop={8}
              onPress={close} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          {options.length > 8 ? <SearchBar value={query} onChangeText={setQuery} placeholder={`Buscar ${label.toLowerCase()}…`} /> : null}

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
            {filtered.length ? filtered.map((option) => {
              const selected = option === value;
              return <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected }}
                aria-pressed={selected} onPress={() => choose(option)}
                style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.pressed]}>
                <Text type="smallBold" numberOfLines={2} style={[styles.optionText, selected && { color: UI.primaryDark }]}>
                  {option}
                </Text>
                {selected ? <Text style={styles.check}>✓</Text> : null}
              </Pressable>;
            }) : <Text type="small" style={styles.empty}>No hay resultados para “{query.trim()}”.</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { color: '#40536B', fontSize: 12.5, letterSpacing: 0.2 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 54, borderWidth: 1,
    borderColor: UI.border, borderRadius: 16, paddingHorizontal: 14, backgroundColor: UI.input,
  },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.85 },
  icon: { fontSize: 16, lineHeight: 22 },
  value: { flex: 1, minWidth: 0, color: UI.ink, fontSize: 15, fontWeight: '500', paddingVertical: 12 },
  placeholder: { color: '#8CA0B8', fontWeight: '400' },
  chevron: { fontSize: 13, lineHeight: 18, color: UI.muted },
  hint: { color: UI.muted, fontSize: 12, lineHeight: 17 },

  overlay: { flex: 1, justifyContent: 'center', padding: 18, backgroundColor: 'rgba(7, 26, 54, 0.45)' },
  menu: {
    width: '100%', maxWidth: 520, maxHeight: '78%', alignSelf: 'center', backgroundColor: UI.surface,
    borderRadius: 22, padding: 16, gap: 12, ...cardShadow,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headTitle: { flex: 1, minWidth: 0 },
  close: { width: 34, height: 34, borderRadius: 17, backgroundColor: UI.input, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 14, lineHeight: 18, fontWeight: '800', color: UI.muted },

  list: { flexGrow: 0, maxHeight: 360 },
  listContent: { gap: 4, paddingBottom: 2 },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48,
    paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12,
  },
  optionSelected: { backgroundColor: UI.tint },
  optionText: { flex: 1, minWidth: 0, fontWeight: '600' },
  check: { fontSize: 15, lineHeight: 20, fontWeight: '800', color: UI.primary },
  empty: { paddingVertical: 18, textAlign: 'center', color: UI.muted },
});
