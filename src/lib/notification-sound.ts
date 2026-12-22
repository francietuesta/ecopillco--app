import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

/**
 * Sonido de aviso de EcoPillco.
 *
 * Un único reproductor comparte el chime entre todos los pop-ups de la app.
 * Si el audio no carga (web sin gesto del usuario, dispositivo en silencio o
 * archivo ausente) la función falla en silencio para no romper la interfaz.
 */
const CHIME = require('../../assets/sounds/notification.wav');

let player: AudioPlayer | null = null;
let audioModeReady = false;

function ensurePlayer(): AudioPlayer | null {
  // En la exportación web estática no existe `window` al evaluar el módulo.
  if (Platform.OS === 'web' && typeof window === 'undefined') return null;
  try {
    if (!player) player = createAudioPlayer(CHIME);
    if (!audioModeReady) {
      audioModeReady = true;
      // En iOS permite oír el aviso incluso con el interruptor de silencio activo.
      void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    }
    return player;
  } catch {
    return null;
  }
}

/**
 * Inicializa el reproductor de sonido antes de que se muestre el primer pop-up.
 * La primera llamada a `createAudioPlayer` crea el motor de audio nativo; si
 * eso ocurre justo cuando el usuario va a tocar el primer botón, el pop-up se
 * siente lento. Precalentarlo en segundo plano evita ese pico.
 */
export function prewarmNotificationSound(): void {
  ensurePlayer();
}

/** Reproduce el chime de notificación. Pensado para cada pop-up visible. */
export function playNotificationSound(): void {
  const current = ensurePlayer();
  if (!current) return;
  try {
    void current.seekTo(0)
      .then(() => current.play())
      .catch(() => {
        try { current.play(); } catch { /* sin audio disponible */ }
      });
  } catch {
    try { current.play(); } catch { /* sin audio disponible */ }
  }
}
