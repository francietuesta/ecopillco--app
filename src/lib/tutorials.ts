import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Tutoriales de convivencia del portal ciudadano.
 *
 * Contenido corto y práctico para aprender hábitos que mejoran el barrio:
 * separación en casa, cuidado de la calle y participación comunitaria.
 * El progreso se guarda por cuenta en el dispositivo.
 */

export type TutorialCategoryId = 'casa' | 'calle' | 'comunidad';

export type TutorialCategory = {
  id: TutorialCategoryId;
  label: string;
  icon: string;
  color: string;
};

export type Tutorial = {
  id: string;
  category: TutorialCategoryId;
  icon: string;
  title: string;
  summary: string;
  intro: string;
  minutes: number;
  steps: string[];
  tips: string[];
  /** Imagen opcional que el administrador puede subir desde el panel. */
  imageUrl?: string | null;
};

export const TUTORIAL_CATEGORIES: TutorialCategory[] = [
  { id: 'casa', label: 'En casa', icon: '🏠', color: '#0F62D6' },
  { id: 'calle', label: 'En tu calle', icon: '🛣️', color: '#C2660B' },
  { id: 'comunidad', label: 'Con tu comunidad', icon: '🤝', color: '#0E8A5F' },
];

export function tutorialCategory(id: TutorialCategoryId): TutorialCategory {
  return TUTORIAL_CATEGORIES.find((category) => category.id === id) ?? TUTORIAL_CATEGORIES[0];
}

export const CITIZEN_TUTORIALS: Tutorial[] = [
  /* ------------------------------- En casa ------------------------------- */
  {
    id: 'separar-bolsas',
    category: 'casa',
    icon: '🗑️',
    title: 'Separa tus residuos en dos bolsas',
    summary: 'El hábito más simple y el que más ayuda: una bolsa para aprovechables y otra para lo no aprovechable.',
    intro: 'Separar en casa toma menos de un minuto al día y evita que materiales que sí sirven terminen en el relleno sanitario.',
    minutes: 4,
    steps: [
      'Ten dos bolsas o tachos: uno para aprovechables (plástico, papel, cartón, vidrio, metal) y otro para lo no aprovechable.',
      'Enjuaga rápido los envases con restos de comida y déjalos secar.',
      'Aplasta botellas y cajas para que ocupen menos espacio.',
      'Saca cada bolsa el día y horario que corresponde a tu zona.',
      'Mantén los restos de comida aparte, para compost o para la bolsa de no aprovechables.',
    ],
    tips: [
      'No mezcles pañales, pilas ni medicamentos con los aprovechables.',
      'Una bolsa bien separada vale más: se recupera más material y los recicladores pueden venderlo.',
      'Enseña el hábito a los niños con un dibujo o color distinto en cada tacho.',
    ],
  },
  {
    id: 'organicos',
    category: 'casa',
    icon: '🥬',
    title: 'Convierte tus restos de comida en compost',
    summary: 'Cáscaras, restos de verduras y café pueden volver a la tierra en lugar de convertirse en basura.',
    intro: 'Hasta la mitad de la basura de una casa son restos orgánicos. Compostarlos reduce olores, moscas y el volumen de tus bolsas.',
    minutes: 6,
    steps: [
      'Junta solo restos vegetales: cáscaras, hojas, restos de frutas y verduras, café y té.',
      'Usa un balde con tapa o una compostera en un lugar ventilado.',
      'Alterna capas de restos húmedos con hojas secas o tierra.',
      'Remueve cada semana y mantén la mezcla húmeda, sin encharcar.',
      'En 2 o 3 meses tendrás abono para tus plantas o tu jardín.',
    ],
    tips: [
      'No agregues carne, huesos, lácteos ni aceite: atraen moscas y mal olor.',
      'Si no tienes jardín, comparte el abono con un vecino o con el vivero del distrito.',
      'Un balde pequeño bajo el lavadero puede reducir casi la mitad de tu basura diaria.',
    ],
  },
  {
    id: 'reciclables',
    category: 'casa',
    icon: '🧴',
    title: 'Prepara plásticos, papel y vidrio para reciclar',
    summary: 'Limpios, secos y compactados, estos materiales se pueden recuperar y volver a usarse.',
    intro: 'Un envase con comida o un papel con aceite ya no se puede reciclar. Prepararlos bien multiplica su valor.',
    minutes: 5,
    steps: [
      'Vacía y enjuaga botellas, frascos y latas; deja que se sequen.',
      'Separa el papel y cartón limpio; no los mojes ni los mezcles con comida.',
      'Retira tapas y etiquetas cuando sea fácil hacerlo.',
      'Compacta cajas y botellas para ahorrar espacio.',
      'Entrega todo en la bolsa de aprovechables el día de recolección.',
    ],
    tips: [
      'El papel sucio con comida o aceite no se recicla.',
      'El vidrio roto debe ir envuelto en papel y rotulado para proteger a quien lo manipula.',
      'Aerosoles y envases de pintura van con residuos peligrosos, no con reciclables.',
    ],
  },
  {
    id: 'peligrosos',
    category: 'casa',
    icon: '🔋',
    title: 'Pilas, medicamentos y residuos peligrosos',
    summary: 'Un solo elemento mal botado puede contaminar mucha agua. Estos residuos necesitan un punto especial.',
    intro: 'Pilas, medicamentos vencidos, pinturas y focos ahorradores no van con la basura común: requieren un manejo distinto.',
    minutes: 4,
    steps: [
      'Guarda pilas, baterías, medicamentos vencidos, pinturas y aerosoles en un envase cerrado.',
      'No los mezcles con la basura común ni los quemes.',
      'Llévalos a los puntos de acopio del distrito o a la campaña de residuos peligrosos.',
      'Si no hay una campaña cerca, consulta al Centro de Ayuda antes de desecharlos.',
      'Nunca viertas aceite usado por el desagüe: guárdalo en una botella cerrada.',
    ],
    tips: [
      'Una sola pila puede contaminar miles de litros de agua.',
      'Las lámparas y focos ahorradores también necesitan manejo especial.',
      'Mantén estos residuos fuera del alcance de los niños.',
    ],
  },
  {
    id: 'reducir-plastico',
    category: 'casa',
    icon: '🛍️',
    title: 'Reduce el plástico de un solo uso',
    summary: 'La mejor basura es la que no se genera. Pequeños cambios diarios hacen una gran diferencia.',
    intro: 'Antes de pensar en reciclar, lo más útil es consumir menos plástico. Es más barato y reduce tu basura desde el origen.',
    minutes: 4,
    steps: [
      'Lleva tu bolsa de tela o carrito cuando vayas al mercado.',
      'Usa botella o termo reutilizable en lugar de botellas descartables.',
      'Di “sin cañita” y “sin bolsa” cuando no los necesites.',
      'Prefiere envases grandes o productos a granel cuando sea posible.',
      'Reutiliza frascos y cajas antes de comprar nuevos.',
    ],
    tips: [
      'Una bolsa de tela puede reemplazar cientos de bolsas plásticas al año.',
      'Evita el tecnopor para alimentos calientes: no se recicla y se rompe en microplásticos.',
      'Comparte el cambio con tu familia: el hábito se contagia.',
    ],
  },

  /* ------------------------------ En tu calle ----------------------------- */
  {
    id: 'sacar-dia',
    category: 'calle',
    icon: '🗓️',
    title: 'Saca tu basura solo el día de recolección',
    summary: 'Sacarla antes llena las calles de bolsas, atrae animales y ensucia tu cuadra.',
    intro: 'Dejar las bolsas en la vereda durante horas o días es una de las principales causas de puntos críticos y malos olores.',
    minutes: 3,
    steps: [
      'Consulta el cronograma de tu zona en la sección Cronograma.',
      'Anota el día y la hora aproximada de paso del camión.',
      'Saca tus bolsas solo cuando se acerque el horario indicado.',
      'Déjalas en la vereda, sin obstruir puertas, rampas ni desagües.',
      'Si te toca turno de noche, usa bolsas resistentes y bien cerradas.',
    ],
    tips: [
      'Puedes seguir al camión en el mapa en vivo para saber cuándo baja por tu calle.',
      'Si el camión ya pasó, espera el siguiente turno: no dejes la bolsa en la calle.',
      'Activa los avisos de la app para recordar el día de recojo.',
    ],
  },
  {
    id: 'bolsas-cerradas',
    category: 'calle',
    icon: '🐕',
    title: 'Bolsas bien cerradas y fuera del alcance de animales',
    summary: 'Un nudo simple evita que perros, moscas y roedores rieguen la basura por tu vereda.',
    intro: 'Una bolsa abierta se rompe en minutos. Cerrarla bien protege tu cuadra y facilita el trabajo del camión.',
    minutes: 3,
    steps: [
      'Usa bolsas resistentes, sin roturas ni restos líquidos.',
      'Ciérralas con doble nudo y saca el aire antes de anudar.',
      'No las llenes de más: una bolsa pesada se rompe al levantarla.',
      'Guarda los residuos con olor en un tacho con tapa hasta el día de recojo.',
      'Si hay animales en tu cuadra, deja las bolsas sobre un banquito o soporte.',
    ],
    tips: [
      'Los restos de comida son los que más atraen animales: escúrrelos y ciérralos primero.',
      'Un poco de cal o vinagre en el tacho ayuda a reducir olores.',
      'Evita bolsas negras demasiado grandes: dificultan la separación.',
    ],
  },
  {
    id: 'no-quemar',
    category: 'calle',
    icon: '🔥',
    title: 'No quemes basura ni poda',
    summary: 'El humo de plásticos y residuos afecta tus pulmones y los de tus vecinos, sobre todo niños y adultos mayores.',
    intro: 'Quemar basura parece una solución rápida, pero libera sustancias tóxicas que se quedan en el aire de todo el barrio.',
    minutes: 4,
    steps: [
      'No quemes bolsas, plásticos, llantas, cables ni envases.',
      'No quemes hojas ni poda: entrégalas según el cronograma o llévalas a un punto de acopio.',
      'Si ves una quema, avisa por Alerta Ciudadana con foto y ubicación.',
      'Habla con tus vecinos sobre alternativas: compost, acopio o recojo del distrito.',
      'Denuncia las quemas recurrentes para que el equipo de limpieza pueda intervenir.',
    ],
    tips: [
      'Quemar plástico libera sustancias tóxicas que se quedan en el aire de tu barrio.',
      'Una quema pequeña también contamina: no hay humo inofensivo.',
      'El compost es la mejor salida para hojas y restos de jardín.',
    ],
  },
  {
    id: 'acequias',
    category: 'calle',
    icon: '🌊',
    title: 'No arrojes residuos a acequias, calles o terrenos',
    summary: 'Los desagües y acequias se tapan con basura y el agua termina inundando viviendas.',
    intro: 'Tu cuadra es parte del sistema de drenaje del distrito. Una bolsa en la acequia puede afectar a muchas familias.',
    minutes: 3,
    steps: [
      'Nunca botes bolsas, envases ni escombros en acequias, canales o quebradas.',
      'No dejes basura en terrenos vacíos ni en la vía pública.',
      'Si ves un punto acumulado, repórtalo con foto desde la app.',
      'Participa en las jornadas de limpieza de tu sector.',
      'Guarda los escombros y coordina su recojo con el servicio de limpieza.',
    ],
    tips: [
      'Una acequia limpia evita inundaciones en temporada de lluvias.',
      'Los escombros no son residuos domiciliarios: no los dejes junto a las bolsas.',
      'Si tu cuadra tiene un punto crítico recurrente, organízate con tus vecinos y reporten juntos.',
    ],
  },
  {
    id: 'areas-comunes',
    category: 'calle',
    icon: '🌳',
    title: 'Cuida los parques y áreas comunes',
    summary: 'Los espacios que compartes también son tu casa: mantenerlos limpios beneficia a todos.',
    intro: 'Un parque limpio es más seguro para los niños y más agradable para todo el barrio. El cuidado empieza por cada uno.',
    minutes: 3,
    steps: [
      'Usa los tachos del parque y no dejes residuos en las bancas ni en el pasto.',
      'Recoge los desechos de tu mascota y llévalos a un tacho.',
      'No dejes bolsas de basura en la puerta del parque: espera el camión.',
      'Respeta las áreas verdes y el mobiliario.',
      'Participa en las faenas de limpieza de tu barrio.',
    ],
    tips: [
      'Una bolsa olvidada atrae perros y se rompe en minutos.',
      'Si encuentras un punto acumulado, repórtalo con foto.',
      'Los parques limpios también atraen más visitantes y comercio local.',
    ],
  },

  /* --------------------------- Con tu comunidad --------------------------- */
  {
    id: 'reciclador',
    category: 'comunidad',
    icon: '🤝',
    title: 'Respeta y apoya el trabajo de recicladores y conductores',
    summary: 'Ellos recuperan material valioso y sostienen el sistema de limpieza de tu distrito.',
    intro: 'El personal del camión y los recicladores trabajan todos los días, muchas veces bajo el sol o la lluvia. Su labor depende de tu colaboración.',
    minutes: 3,
    steps: [
      'Entrega tus reciclables limpios, secos y separados: facilitas su trabajo.',
      'Saca las bolsas en el horario acordado y no revuelvas lo que ya separaste.',
      'Trata con respeto a recicladores y al personal del camión.',
      'No dejes objetos punzantes sueltos: envuélvelos y avísalo.',
      'Si ves una buena práctica, cuéntala en Calificar el servicio.',
    ],
    tips: [
      'No retires material de las bolsas que otra persona ya separó.',
      'Un saludo y un vaso de agua en días de calor también cuentan.',
      'Enséñales a los niños que su trabajo es parte del cuidado de la ciudad.',
    ],
  },
  {
    id: 'reportar',
    category: 'comunidad',
    icon: '📍',
    title: 'Reporta un punto crítico correctamente',
    summary: 'Un reporte con foto y ubicación exacta permite que el equipo de limpieza actúe más rápido.',
    intro: 'Reportar bien evita viajes perdidos y acelera la limpieza. Tú conoces tu calle mejor que nadie.',
    minutes: 4,
    steps: [
      'Abre Alerta Ciudadana y marca el punto exacto en el mapa.',
      'Elige el tipo de problema: basura acumulada, escombros, quema o desagüe.',
      'Describe lo que ves con tus palabras.',
      'Adjunta una foto clara si puedes.',
      'Envía el reporte y revisa su estado en la app.',
    ],
    tips: [
      'No te expongas para tomar la foto: prioriza tu seguridad.',
      'Un reporte por punto evita duplicados y agiliza la atención.',
      'Si el problema es urgente o peligroso, llama al servicio de limpieza además de reportar.',
    ],
  },
  {
    id: 'cronograma',
    category: 'comunidad',
    icon: '📅',
    title: 'Consulta el cronograma y los avisos de tu zona',
    summary: 'Conoce el día, el turno y el camión que pasa por tu calle para no perder la recolección.',
    intro: 'El cronograma puede cambiar por feriados o campañas. Revisarlo te evita sacar la basura en vano.',
    minutes: 3,
    steps: [
      'Abre la sección Cronograma desde el menú o el inicio.',
      'Ubica tu zona: Cayhuayna o Pillcomarca centro.',
      'Revisa el día, el turno y el tipo de residuo que corresponde.',
      'Define tu punto de recolección para recibir la estimación del camión.',
      'Activa los avisos para recordar la fecha.',
    ],
    tips: [
      'Revisa los avisos de la app cuando haya feriados.',
      'Sigue al camión en el mapa en vivo si tienes dudas del horario.',
      'Guarda el cronograma en el calendario de tu celular.',
    ],
  },
];

/* --------------------------- Progreso de aprendizaje --------------------------- */

const progressKey = (userId: string) => `ecopillco.tutorials:${userId}`;

/** IDs de tutoriales que la cuenta marcó como aprendidos. */
export async function loadTutorialProgress(userId?: string | null): Promise<string[]> {
  if (!userId) return [];
  try {
    const raw = await AsyncStorage.getItem(progressKey(userId));
    const value: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export async function saveTutorialProgress(userId: string, completedIds: string[]): Promise<void> {
  try {
    await AsyncStorage.setItem(progressKey(userId), JSON.stringify(completedIds));
  } catch {
    // El progreso es local: si falla el almacenamiento no se bloquea la lectura.
  }
}
