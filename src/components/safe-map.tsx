import React from 'react';
import { Platform, View, StyleSheet } from 'react-native';

let MapView: any = null;
let Marker: any = null;
let Polyline: any = null;
let PROVIDER_DEFAULT: any = null;

if (Platform.OS !== 'web') {
  try {
    // Native-only: importing this module on web would load unsupported native views.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Maps = require('react-native-maps');
    MapView = Maps.default;
    Marker = Maps.Marker;
    Polyline = Maps.Polyline;
    PROVIDER_DEFAULT = Maps.PROVIDER_DEFAULT;
  } catch {
    // Fallback if native module not available
  }
}

export { Marker, Polyline, PROVIDER_DEFAULT };

export default function SafeMap(props: any) {
  if (Platform.OS === 'web' || !MapView) {
    return (
      <View style={[styles.fallback, props.style]}>
        {props.fallback}
      </View>
    );
  }
  return <MapView {...props} />;
}

const styles = StyleSheet.create({
  fallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#e8f5e9',
  },
});
