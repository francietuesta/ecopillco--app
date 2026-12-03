import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Guía introductoria del portal ciudadano (Módulo de incorporación).
 *
 * El recorrido se muestra una sola vez por cuenta, justo después de crear la
 * cuenta o iniciar sesión por primera vez. Después puede repetirse desde el
 * menú ☰ → "Cómo funciona la app".
 */

export type TourBullet = { icon: string; text: string };

export type TourStep = {
  key: string;
  icon: string;
  title: string;
  description: string;
  bullets: TourBullet[];
};

const storageKey = (userId: string) => `ecopillco.tour:${userId}`;

/** Caché en memoria: evita un parpadeo de carga al volver al inicio. */
const seenCache = new Set<string>();

/** Estado conocido de la guía: true/false si ya se consultó, null si falta leer el almacenamiento. */
export function cachedCitizenTourSeen(userId?: string | null): boolean | null {
  if (!userId) return false;
  return seenCache.has(userId) ? true : null;
}

/** Si la cuenta ya completó (u omitió) la guía. */
export async function hasSeenCitizenTour(userId: string): Promise<boolean> {
  if (seenCache.has(userId)) return true;
  try {
    const seen = await AsyncStorage.getItem(storageKey(userId)) === 'done';
    if (seen) seenCache.add(userId);
    return seen;
  } catch {
    return false;
  }
}

/** Marca la guía como vista para no volver a mostrarla al iniciar sesión. */
export async function markCitizenTourSeen(userId: string): Promise<void> {
  seenCache.add(userId);
  try {
    await AsyncStorage.setItem(storageKey(userId), 'done');
  } catch {
    // Sin almacenamiento disponible la guía se vuelve a mostrar; no bloquea el acceso.
  }
}

/** Permite ver la guía otra vez, por ejemplo desde un botón "Ver de nuevo". */
export async function resetCitizenTour(userId: string): Promise<void> {
  seenCache.delete(userId);
  try {
    await AsyncStorage.removeItem(storageKey(userId));
  } catch {
    // Ignorado: solo afecta al recordatorio de la guía.
  }
}

/** Recorrido explicativo de cada sección del portal ciudadano. */
export const CITIZEN_TOUR_STEPS: TourStep[] = [
  {
    key: 'bienvenida',
    icon: '👋',
    title: '¡Hola, vecino!',
    description: 'EcoPillco conecta tu casa con la recolección del distrito. En menos de un minuto te mostramos cada sección y cómo funciona.',
    bullets: [
      { icon: '🚛', text: 'Mira dónde está el camión de tu zona y cuánto falta para que llegue.' },
      { icon: '📍', text: 'Reporta puntos críticos con foto y ubicación.' },
      { icon: '🎁', text: 'Descubre promociones por reciclar y califica el servicio.' },
    ],
  },
  {
    key: 'inicio',
    icon: '🏠',
    title: 'Inicio: tu resumen diario',
    description: 'Es la primera pantalla al entrar. Reúne lo más importante de tu zona en un solo lugar.',
    bullets: [
      { icon: '🚛', text: 'Tarjeta “Tu camión en el mapa” con la llegada estimada a tu punto.' },
      { icon: '🔔', text: 'Avisos del servicio de recolección, horarios y campañas vigentes.' },
      { icon: '🧩', text: 'Accesos rápidos a Cronograma, Avisos, Ayuda, Reportar, Obras y Calificar.' },
    ],
  },
  {
    key: 'punto',
    icon: '📍',
    title: 'Mi punto de recolección',
    description: 'Guarda tu dirección una sola vez y la app calcula qué camión te corresponde y a qué hora pasa por tu casa.',
    bullets: [
      { icon: '✏️', text: 'Define o cambia tu ubicación desde Inicio o el menú → “Mi domicilio”.' },
      { icon: '🚛', text: 'La app detecta la ruta que cubre tu casa y su horario.' },
      { icon: '⏱️', text: 'Verás los minutos y metros que faltan para el paso del camión.' },
    ],
  },
  {
    key: 'mapa',
    icon: '🗺️',
    title: 'Mapa en vivo',
    description: 'Sigue al camión de tu ruta sobre el mapa, en vista de calles o satélite.',
    bullets: [
      { icon: '🛰️', text: 'Cambia entre Mapa y Satélite en la parte superior.' },
      { icon: '⌄', text: 'Toca ⌄ o desliza la tarjeta del camión hacia abajo para minimizarla y ver más mapa.' },
      { icon: '🙈', text: '“Ocultar ruta del mapa” quita o vuelve a mostrar el recorrido.' },
      { icon: '⌂', text: 'El botón de casa te centra en tu punto de recolección.' },
    ],
  },
  {
    key: 'cronograma',
    icon: '🗓️',
    title: 'Cronograma distrital',
    description: 'Consulta los días, turnos y rutas de recolección de cada sector del distrito.',
    bullets: [
      { icon: '🕒', text: 'Horarios por zona: Cayhuayna y Pillcomarca centro.' },
      { icon: '♻️', text: 'Qué tipo de residuo se recoge cada día.' },
      { icon: '🔔', text: 'Activa los avisos para no olvidar sacar tus bolsas.' },
    ],
  },
  {
    key: 'reportes',
    icon: '🚨',
    title: 'Reportes y alertas',
    description: 'Avisa al equipo de limpieza si hay basura acumulada, escombros o quema de residuos.',
    bullets: [
      { icon: '📍', text: 'Marca el punto exacto en el mapa.' },
      { icon: '📷', text: 'Adjunta una foto y describe lo que observas.' },
      { icon: '🕒', text: 'Sigue el estado de tus reportes desde la app.' },
    ],
  },
  {
    key: 'avisos',
    icon: '🔔',
    title: 'Avisos y novedades',
    description: 'Mantente al día con lo que publica el distrito para tu sector.',
    bullets: [
      { icon: '📣', text: 'Notificaciones: horarios, alertas y campañas.' },
      { icon: '📰', text: 'Novedades: noticias y actividades del distrito.' },
    ],
  },
  {
    key: 'beneficios',
    icon: '🎁',
    title: 'Beneficios, obras y calificación',
    description: 'Participa y aprovecha lo que el distrito tiene para ti.',
    bullets: [
      { icon: '🎁', text: 'Promociones en comercios que apoyan el reciclaje.' },
      { icon: '🏗️', text: 'Obras y proyectos que avanzan en tu zona.' },
      { icon: '⭐', text: 'Califica el servicio de recolección y ayuda a mejorarlo.' },
    ],
  },
  {
    key: 'ayuda',
    icon: '💡',
    title: 'Ayuda y menú',
    description: '¿Tienes dudas? El Centro de Ayuda reúne guías paso a paso y un canal directo con el equipo de limpieza.',
    bullets: [
      { icon: '📚', text: 'Tutoriales: hábitos de reciclaje y convivencia para tu barrio.' },
      { icon: '📖', text: 'Guías para separar residuos, revisar el cronograma y reportar.' },
      { icon: '✉️', text: 'Escríbenos tu consulta; puedes adjuntar una foto.' },
      { icon: '☰', text: 'El menú reúne todas las secciones y la opción de cerrar sesión.' },
      { icon: '🎓', text: 'Puedes repetir esta guía desde el menú → “Cómo funciona la app”.' },
    ],
  },
  {
    key: 'listo',
    icon: '✅',
    title: '¡Todo listo!',
    description: 'Ya conoces tu app. Empieza definiendo tu punto de recolección: con eso activamos los avisos de tu camión.',
    bullets: [
      { icon: '1️⃣', text: 'Define tu ubicación desde Inicio.' },
      { icon: '2️⃣', text: 'Revisa el cronograma de tu zona.' },
      { icon: '3️⃣', text: 'Sigue el camión en el mapa en vivo.' },
    ],
  },
];
