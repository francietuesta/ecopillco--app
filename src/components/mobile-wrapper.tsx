import React from 'react';
import { View, StyleSheet, Platform } from 'react-native';

export function MobileWrapper({ children }: { children: React.ReactNode }) {
  if (Platform.OS === 'web') {
    return (
      <View style={styles.webOuterContainer}>
        <View style={styles.mobileFrame}>
          {children}
        </View>
      </View>
    );
  }
  return <View style={{ flex: 1, backgroundColor: '#F4F6F8' }}>{children}</View>;
}

const styles = StyleSheet.create({
  webOuterContainer: {
    flex: 1,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: '100vh',
    padding: 16,
  },
  mobileFrame: {
    width: '100%',
    maxWidth: 480,
    height: '100%',
    maxHeight: 900,
    backgroundColor: '#F4F6F8',
    borderRadius: 36,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.25,
    shadowRadius: 32,
    elevation: 16,
    borderWidth: 10,
    borderColor: '#1F2937',
  },
});
