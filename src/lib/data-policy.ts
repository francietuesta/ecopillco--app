import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Consentimiento de la política de tratamiento de datos personales
 * (Ley N.º 29733, Perú).
 *
 * Se solicita una sola vez por cuenta ciudadana: la primera vez que la
 * persona ingresa después de iniciar sesión. La aceptación queda guardada en
 * el almacenamiento del dispositivo asociada al ID del usuario, igual que la
 * guía de bienvenida, para no volver a pedirla en los siguientes ingresos.
 */

/** Versión de la política aceptada; coincide con la fecha de actualización publicada. */
export const DATA_POLICY_VERSION = '2026-11-30';

const storageKey = (userId: string) => `ecopillco.data-policy:${userId}`;

type DataPolicyAcceptance = {
  version: string;
  acceptedAt: string;
};

/** Caché en memoria: evita un parpadeo de carga al volver al inicio. */
const acceptedCache = new Set<string>();

/** Estado conocido: true/false si ya se consultó, null si falta leer el almacenamiento. */
export function cachedDataPolicyAccepted(userId?: string | null): boolean | null {
  if (!userId) return false;
  return acceptedCache.has(userId) ? true : null;
}

function parseAcceptance(raw: string | null): DataPolicyAcceptance | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DataPolicyAcceptance>;
    if (typeof parsed.version === 'string' && parsed.version === DATA_POLICY_VERSION) {
      return {
        version: parsed.version,
        acceptedAt: typeof parsed.acceptedAt === 'string' ? parsed.acceptedAt : '',
      };
    }
    return null;
  } catch {
    return raw === DATA_POLICY_VERSION ? { version: raw, acceptedAt: '' } : null;
  }
}

/** Si la cuenta ya aceptó la política vigente. */
export async function hasAcceptedDataPolicy(userId: string): Promise<boolean> {
  if (acceptedCache.has(userId)) return true;
  try {
    const accepted = parseAcceptance(await AsyncStorage.getItem(storageKey(userId))) !== null;
    if (accepted) acceptedCache.add(userId);
    return accepted;
  } catch {
    return false;
  }
}

/** Guarda la aceptación para no volver a mostrar el aviso a esta cuenta. */
export async function acceptDataPolicy(userId: string): Promise<void> {
  acceptedCache.add(userId);
  const acceptance: DataPolicyAcceptance = {
    version: DATA_POLICY_VERSION,
    acceptedAt: new Date().toISOString(),
  };
  try {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(acceptance));
  } catch {
    // Sin almacenamiento disponible se volverá a pedir en el próximo ingreso;
    // la aceptación actual sí permite continuar.
  }
}

/** Útil para pruebas o soporte: olvida la aceptación local de una cuenta. */
export async function resetDataPolicyAcceptance(userId: string): Promise<void> {
  acceptedCache.delete(userId);
  try {
    await AsyncStorage.removeItem(storageKey(userId));
  } catch {
    // Ignorado: solo afecta al aviso de consentimiento.
  }
}
