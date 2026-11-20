import React from 'react';
import { Modal, View, TouchableOpacity, Text, StyleSheet, Dimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { UI } from '@/constants/theme';

type MenuItem = {
  label: string;
  to: string;
};

export const DropdownMenu = ({ items, visible, onClose }: { items: MenuItem[]; visible: boolean; onClose: () => void }) => {
  const router = useRouter();
  const { width } = Dimensions.get('window');
  const menuWidth = width * 0.85;

  return (
    <Modal
      visible={visible}
      onRequestClose={onClose}
      transparent
      statusBarTranslucent
    >
      {/* Overlay that closes the menu when tapped */}
      <TouchableOpacity style={styles.overlay} onPress={onClose} />

      {/* Menu container that slides up from bottom */}
      <View
        style={[
          styles.menuContainer,
          { width: menuWidth, maxWidth: width * 0.9 },
        ]}
      >
        {items.map((item) => (
          <TouchableOpacity
            key={item.to}
            style={styles.menuItem}
            onPress={() => {
              router.push(item.to as any);
              onClose();
            }}
          >
            <Text style={styles.menuItemText}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  menuContainer: {
    backgroundColor: UI.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
    marginBottom: 20,
  },
  menuItem: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: UI.border,
    backgroundColor: UI.surface,
  },
  menuItemText: {
    color: UI.ink,
    fontSize: 16,
    fontWeight: '500',
  },
});