import { Redirect } from 'expo-router';

/** La app del conductor ya no muestra mapas; cualquier acceso vuelve al recorrido. */
export default function CollectorMapScreen() {
  return <Redirect href="/collector-route" />;
}
