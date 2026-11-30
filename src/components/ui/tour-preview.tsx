import { type ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { cardShadow, softShadow, UI } from '@/constants/theme';

/**
 * Vista previa ilustrada de las secciones del portal ciudadano.
 *
 * Cada paso del recorrido dibuja una maqueta de la pantalla real (cabecera,
 * tarjetas, mapa, navegación inferior) usando solo Views, para que la guía
 * muestre *cómo se ve* cada sección además de explicarla. No consulta datos
 * ni monta el mapa real: es decorativo y por eso queda oculto a lectores de
 * pantalla.
 */

const NAV_ITEMS = [
  { icon: '⌂', label: 'Inicio' },
  { icon: '▤', label: 'Novedades' },
  { icon: '◉', label: 'Avisos' },
  { icon: '◇', label: 'Beneficios' },
  { icon: '⊞', label: 'Servicios' },
];

export function TourPreview({ stepKey }: { stepKey: string }) {
  const Preview = PREVIEWS[stepKey] ?? InicioPreview;
  return <View style={styles.device} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <View pointerEvents="none" style={styles.glowA} />
    <View pointerEvents="none" style={styles.glowB} />
    <View style={styles.screen}>
      <Preview />
    </View>
  </View>;
}

/* ---------------------------------------------------------------- piezas */

function TopBar({ title, subtitle }: { title: string; subtitle?: string }) {
  return <View style={styles.topBar}>
    <View style={styles.topBarMark}><Text style={styles.topBarMarkText}>♻</Text></View>
    <View style={styles.topBarText}>
      <Text style={styles.topBarTitle} numberOfLines={1}>{title}</Text>
      {subtitle ? <Text style={styles.topBarSub} numberOfLines={1}>{subtitle}</Text> : null}
    </View>
    <Text style={styles.topBarMenu}>☰</Text>
  </View>;
}

function BottomNav({ active = 'Inicio' }: { active?: string }) {
  return <View style={styles.nav}>
    {NAV_ITEMS.map((item) => {
      const on = item.label === active;
      return <View key={item.label} style={styles.navItem}>
        <View style={[styles.navIcon, on && styles.navIconOn]}>
          <Text style={[styles.navGlyph, on && styles.navGlyphOn]}>{item.icon}</Text>
        </View>
        <Text style={[styles.navLabel, on && styles.navLabelOn]} numberOfLines={1}>{item.label}</Text>
      </View>;
    })}
  </View>;
}

function MiniMap({ route = false, truck = false, pin = false }: {
  route?: boolean; truck?: boolean; pin?: boolean;
}) {
  return <View style={styles.map}>
    <View style={[styles.mapBlock, { top: 12, left: 16, width: '30%', height: 30 }]} />
    <View style={[styles.mapBlock, { top: 10, right: 20, width: '22%', height: 40 }]} />
    <View style={[styles.mapBlock, { bottom: 14, left: 26, width: '26%', height: 26 }]} />
    <View style={[styles.mapBlock, { bottom: 18, right: 14, width: '20%', height: 34 }]} />
    <View style={[styles.mapRoad, { top: '44%', left: '-10%', width: '120%' }]} />
    <View style={[styles.mapRoad, { top: '-24%', left: '44%', width: '140%', transform: [{ rotate: '86deg' }] }]} />
    <View style={[styles.mapRoad, { top: '70%', left: '-8%', width: '72%', transform: [{ rotate: '-26deg' }] }]} />
    {route ? <>
      <View style={[styles.routeSeg, { top: '48%', left: '20%', width: '40%' }]} />
      <View style={[styles.routeSeg, { top: '34%', left: '58%', width: 4, height: '16%' }]} />
      <View style={[styles.routeSeg, { top: '34%', left: '58%', width: '20%' }]} />
    </> : null}
    {pin ? <View style={styles.mapCenter} pointerEvents="none">
      <View style={styles.pinPulse} />
      <View style={styles.pin}><View style={styles.pinDot} /></View>
    </View> : null}
    {truck ? <View style={styles.truckMark}><Text style={styles.truckEmoji}>🚛</Text></View> : null}
  </View>;
}

/* -------------------------------------------------------------- maquetas */

function BienvenidaPreview() {
  return <>
    <TopBar title="EcoPillco." subtitle="Pillcomarca · Portal ciudadano" />
    <View style={styles.body}>
      <Text style={styles.greeting}>Hola, vecino 👋</Text>
      <View style={styles.truckCard}>
        <View style={styles.truckIcon}><Text style={styles.truckIconEmoji}>🚛</Text></View>
        <View style={styles.grow}>
          <Text style={styles.cardTitle} numberOfLines={1}>Ruta I · Cayhuayna</Text>
          <Text style={styles.cardMeta} numberOfLines={1}>Camión 3 · 7:00 – 9:00</Text>
        </View>
        <View style={styles.pillGreen}><Text style={styles.pillGreenText}>En línea</Text></View>
      </View>
      <View style={styles.statsRow}>
        <View style={styles.statCol}>
          <Text style={styles.statValue}>≈ 8 min</Text>
          <Text style={styles.statLabel}>Llegada estimada</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statCol}>
          <Text style={styles.statValue}>420 m</Text>
          <Text style={styles.statLabel}>Distancia</Text>
        </View>
      </View>
    </View>
    <BottomNav />
  </>;
}

function InicioPreview() {
  return <>
    <TopBar title="EcoPillco." subtitle="Pillcomarca · Portal ciudadano" />
    <View style={styles.body}>
      <View style={styles.truckCard}>
        <View style={styles.truckIcon}><Text style={styles.truckIconEmoji}>🚛</Text></View>
        <View style={styles.grow}>
          <Text style={styles.cardTitle} numberOfLines={1}>Tu camión en el mapa</Text>
          <Text style={styles.cardMeta} numberOfLines={1}>Ruta I · ≈ 8 min de tu punto</Text>
        </View>
        <View style={styles.pillGreen}><Text style={styles.pillGreenText}>En línea</Text></View>
      </View>
      <View style={styles.tileGrid}>
        {[
          { icon: '🗓️', label: 'Cronograma' },
          { icon: '🔔', label: 'Avisos' },
          { icon: '💡', label: 'Ayuda' },
          { icon: '📍', label: 'Reportar' },
          { icon: '🏗️', label: 'Obras' },
          { icon: '⭐', label: 'Calificar' },
        ].map((tile) => <View key={tile.label} style={styles.tile}>
          <Text style={styles.tileEmoji}>{tile.icon}</Text>
          <Text style={styles.tileLabel} numberOfLines={1}>{tile.label}</Text>
        </View>)}
      </View>
    </View>
    <BottomNav />
  </>;
}

function PuntoPreview() {
  return <>
    <TopBar title="Mi punto" subtitle="Tu domicilio de recolección" />
    <View style={styles.body}>
      <MiniMap pin />
      <View style={styles.locationCard}>
        <View style={styles.locationIcon}><Text style={styles.locationEmoji}>📍</Text></View>
        <View style={styles.grow}>
          <Text style={styles.cardTitle} numberOfLines={1}>Av. Universitaria 245</Text>
          <Text style={styles.cardMeta} numberOfLines={1}>Ruta I · Camión 3</Text>
        </View>
        <Text style={styles.etaValue}>≈ 6 min</Text>
      </View>
    </View>
  </>;
}

function MapaPreview() {
  return <>
    <TopBar title="Mapa en vivo" subtitle="Sigue el camión de tu ruta" />
    <View style={styles.body}>
      <View style={styles.mapWrap}>
        <MiniMap route truck />
        <View style={styles.mapChips}>
          <View style={styles.mapChipOn}><Text style={styles.mapChipOnText}>Mapa</Text></View>
          <View style={styles.mapChip}><Text style={styles.mapChipText}>Satélite</Text></View>
        </View>
        <View style={styles.mapCard}>
          <View style={styles.mapCardRow}>
            <View style={styles.truckIcon}><Text style={styles.truckIconEmoji}>🚛</Text></View>
            <View style={styles.grow}>
              <Text style={styles.cardTitle} numberOfLines={1}>Ruta I · Camión 3</Text>
              <Text style={styles.cardMeta} numberOfLines={1}>≈ 8 min · 420 m para llegar</Text>
            </View>
            <View style={styles.mapHome}><Text style={styles.mapHomeGlyph}>⌂</Text></View>
          </View>
          <Text style={styles.linkSmall}>Ocultar ruta del mapa</Text>
        </View>
      </View>
    </View>
  </>;
}

function CronogramaPreview() {
  return <>
    <TopBar title="Cronograma" subtitle="Días y horas por zona" />
    <View style={styles.body}>
      <View style={styles.chipRow}>
        <View style={styles.chipOn}><Text style={styles.chipOnText}>Cayhuayna</Text></View>
        <View style={styles.chip}><Text style={styles.chipText}>Pillcomarca centro</Text></View>
      </View>
      {[
        { day: 'LUN', date: '12', route: 'Ruta I', type: 'Orgánico', time: '7:00 – 9:00', tone: UI.primary },
        { day: 'MIÉ', date: '14', route: 'Ruta II', type: 'Reciclable', time: '8:00 – 10:00', tone: '#1E9E6A' },
        { day: 'VIE', date: '16', route: 'Ruta I', type: 'No reciclable', time: '7:00 – 9:00', tone: UI.accent },
      ].map((row) => <View key={row.day} style={styles.scheduleRow}>
        <View style={[styles.dayBox, { backgroundColor: `${row.tone}14` }]}>
          <Text style={[styles.dayName, { color: row.tone }]}>{row.day}</Text>
          <Text style={[styles.dayDate, { color: row.tone }]}>{row.date}</Text>
        </View>
        <View style={styles.grow}>
          <Text style={styles.cardTitle} numberOfLines={1}>{row.route}</Text>
          <Text style={styles.cardMeta} numberOfLines={1}>{row.time}</Text>
        </View>
        <View style={[styles.typePill, { backgroundColor: `${row.tone}16` }]}>
          <Text style={[styles.typePillText, { color: row.tone }]} numberOfLines={1}>{row.type}</Text>
        </View>
      </View>)}
    </View>
  </>;
}

function ReportesPreview() {
  return <>
    <TopBar title="Reportar" subtitle="Punto crítico en tu zona" />
    <View style={styles.body}>
      <View style={styles.photoBox}>
        <Text style={styles.photoEmoji}>📷</Text>
        <Text style={styles.photoLabel}>Añadir foto del punto</Text>
      </View>
      <View style={styles.reportRow}>
        <Text style={styles.reportEmoji}>📍</Text>
        <Text style={styles.cardTitle} numberOfLines={1}>Av. Los Andes s/n</Text>
        <View style={styles.pillAmber}><Text style={styles.pillAmberText}>En revisión</Text></View>
      </View>
      <View style={styles.textLines}>
        <View style={[styles.textLine, { width: '92%' }]} />
        <View style={[styles.textLine, { width: '64%' }]} />
      </View>
      <View style={styles.ctaMock}><Text style={styles.ctaMockText}>Enviar reporte</Text></View>
    </View>
  </>;
}

function AvisosPreview() {
  return <>
    <TopBar title="Avisos" subtitle="Novedades de la municipalidad" />
    <View style={styles.body}>
      <View style={[styles.noticeRow, styles.noticeRowNew]}>
        <View style={styles.noticeIcon}><Text style={styles.noticeEmoji}>🔔</Text></View>
        <View style={styles.grow}>
          <Text style={styles.cardTitle} numberOfLines={1}>Nuevo horario Ruta I</Text>
          <Text style={styles.cardMeta} numberOfLines={1}>Hace 5 min · Cayhuayna</Text>
        </View>
        <View style={styles.unreadDot} />
      </View>
      <View style={styles.noticeRow}>
        <View style={styles.noticeIcon}><Text style={styles.noticeEmoji}>🎉</Text></View>
        <View style={styles.grow}>
          <Text style={styles.cardTitle} numberOfLines={1}>Campaña de reciclaje</Text>
          <Text style={styles.cardMeta} numberOfLines={1}>Ayer · Todo el distrito</Text>
        </View>
      </View>
      <View style={styles.noticeRow}>
        <View style={styles.noticeIcon}><Text style={styles.noticeEmoji}>📰</Text></View>
        <View style={styles.grow}>
          <Text style={styles.cardTitle} numberOfLines={1}>Novedades del distrito</Text>
          <Text style={styles.cardMeta} numberOfLines={1}>Lunes · Pillcomarca</Text>
        </View>
      </View>
    </View>
    <BottomNav active="Avisos" />
  </>;
}

function BeneficiosPreview() {
  return <>
    <TopBar title="Beneficios" subtitle="Reciclar tiene recompensas" />
    <View style={styles.body}>
      <View style={styles.promoCard}>
        <View pointerEvents="none" style={styles.promoGlow} />
        <View style={styles.grow}>
          <Text style={styles.promoTag}>BENEFICIOS VERDES</Text>
          <Text style={styles.promoTitle}>20% de descuento</Text>
          <Text style={styles.promoMeta} numberOfLines={1}>Café Verde · por reciclar</Text>
        </View>
        <Text style={styles.promoEmoji}>🎁</Text>
      </View>
      <View style={styles.ratingCard}>
        <View style={styles.grow}>
          <Text style={styles.cardTitle} numberOfLines={1}>Califica el servicio</Text>
          <Text style={styles.cardMeta} numberOfLines={1}>Tu opinión mejora la recolección</Text>
        </View>
        <Text style={styles.stars}>★★★★★</Text>
      </View>
      <View style={styles.workCard}>
        <View style={styles.grow}>
          <Text style={styles.cardTitle} numberOfLines={1}>Obras en tu zona</Text>
          <View style={styles.workTrack}><View style={styles.workFill} /></View>
        </View>
        <Text style={styles.workValue}>65%</Text>
      </View>
    </View>
  </>;
}

function AyudaPreview() {
  return <>
    <TopBar title="Centro de ayuda" subtitle="Guías paso a paso" />
    <View style={styles.body}>
      {[
        { icon: '📚', title: 'Tutoriales', meta: 'Hábitos para tu barrio' },
        { icon: '📖', title: 'Guías de uso', meta: 'Separa residuos y reporta' },
        { icon: '✉️', title: 'Escríbenos', meta: 'Consultas y reclamos' },
      ].map((row) => <View key={row.title} style={styles.helpRow}>
        <View style={styles.noticeIcon}><Text style={styles.noticeEmoji}>{row.icon}</Text></View>
        <View style={styles.grow}>
          <Text style={styles.cardTitle} numberOfLines={1}>{row.title}</Text>
          <Text style={styles.cardMeta} numberOfLines={1}>{row.meta}</Text>
        </View>
        <Text style={styles.arrow}>›</Text>
      </View>)}
      <View style={styles.helpNote}>
        <Text style={styles.helpNoteText}>☰  El menú reúne todas las secciones.</Text>
      </View>
    </View>
  </>;
}

function ListoPreview() {
  return <>
    <TopBar title="EcoPillco." subtitle="Guía completada" />
    <View style={styles.body}>
      <View style={styles.doneCircle}><Text style={styles.doneCheck}>✓</Text></View>
      <Text style={styles.doneTitle}>¡Todo listo!</Text>
      <Text style={styles.doneMeta}>Ya conoces tu app.</Text>
      <View style={styles.doneList}>
        {['Define tu ubicación', 'Revisa el cronograma', 'Sigue el camión'].map((item, i) => (
          <View key={item} style={styles.doneRow}>
            <View style={styles.doneTick}><Text style={styles.doneTickText}>{i === 2 ? '3' : '✓'}</Text></View>
            <Text style={styles.doneItem} numberOfLines={1}>{item}</Text>
          </View>
        ))}
      </View>
    </View>
  </>;
}

const PREVIEWS: Record<string, () => ReactElement> = {
  bienvenida: BienvenidaPreview,
  inicio: InicioPreview,
  punto: PuntoPreview,
  mapa: MapaPreview,
  cronograma: CronogramaPreview,
  reportes: ReportesPreview,
  avisos: AvisosPreview,
  beneficios: BeneficiosPreview,
  ayuda: AyudaPreview,
  listo: ListoPreview,
};

/* --------------------------------------------------------------- estilos */

const styles = StyleSheet.create({
  device: {
    alignSelf: 'stretch', borderRadius: 30, padding: 7, backgroundColor: UI.primaryDeep,
    borderWidth: 1, borderColor: '#0A3D86', overflow: 'hidden', ...cardShadow,
  },
  glowA: { position: 'absolute', width: 170, height: 170, borderRadius: 85, backgroundColor: UI.primaryBright, opacity: 0.4, top: -90, right: -40 },
  glowB: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: UI.accent, opacity: 0.28, bottom: -70, left: -30 },

  screen: { height: 254, borderRadius: 24, overflow: 'hidden', backgroundColor: UI.background },

  topBar: {
    flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: UI.primary,
    paddingHorizontal: 10, paddingVertical: 7, borderBottomLeftRadius: 16, borderBottomRightRadius: 16,
  },
  topBarMark: { width: 24, height: 24, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  topBarMarkText: { color: '#FFFFFF', fontSize: 13, lineHeight: 17, fontWeight: '800' },
  topBarText: { flex: 1, minWidth: 0 },
  topBarTitle: { color: '#FFFFFF', fontSize: 11.5, lineHeight: 15, fontWeight: '800', letterSpacing: -0.2 },
  topBarSub: { color: 'rgba(255,255,255,0.82)', fontSize: 7.5, lineHeight: 10, fontWeight: '600' },
  topBarMenu: { color: '#FFFFFF', fontSize: 13, lineHeight: 17, fontWeight: '800', paddingHorizontal: 2 },

  body: { flex: 1, paddingHorizontal: 9, paddingVertical: 8, gap: 6 },

  grow: { flex: 1, minWidth: 0 },

  greeting: { color: UI.ink, fontSize: 11, lineHeight: 15, fontWeight: '800', letterSpacing: -0.2 },

  truckCard: {
    flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: UI.surface,
    borderRadius: 12, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 8, paddingVertical: 7,
  },
  truckIcon: { width: 26, height: 26, borderRadius: 9, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  truckIconEmoji: { fontSize: 13, lineHeight: 17 },
  cardTitle: { color: UI.ink, fontSize: 9, lineHeight: 12, fontWeight: '800' },
  cardMeta: { color: UI.muted, fontSize: 7.5, lineHeight: 10.5, fontWeight: '600' },

  pillGreen: { backgroundColor: UI.tint, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  pillGreenText: { color: UI.primaryDark, fontSize: 7, lineHeight: 10, fontWeight: '800' },
  pillAmber: { backgroundColor: UI.accentTint, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  pillAmberText: { color: UI.amber, fontSize: 7, lineHeight: 10, fontWeight: '800' },

  statsRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: UI.surface, borderRadius: 12, borderWidth: 1, borderColor: UI.border, paddingVertical: 6 },
  statCol: { flex: 1, alignItems: 'center', gap: 1 },
  statValue: { color: UI.ink, fontSize: 12, lineHeight: 16, fontWeight: '800', letterSpacing: -0.3 },
  statLabel: { color: UI.muted, fontSize: 6.5, lineHeight: 9, fontWeight: '600' },
  statDivider: { width: 1, height: 20, backgroundColor: UI.border },

  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  tile: {
    flexGrow: 1, flexBasis: '30%', alignItems: 'center', justifyContent: 'center', gap: 1,
    backgroundColor: UI.surface, borderRadius: 10, borderWidth: 1, borderColor: UI.border, paddingVertical: 5,
  },
  tileEmoji: { fontSize: 11, lineHeight: 14 },
  tileLabel: { color: UI.ink, fontSize: 6.5, lineHeight: 9, fontWeight: '700' },

  nav: {
    flexDirection: 'row', backgroundColor: UI.surface, paddingVertical: 4, paddingHorizontal: 3,
    borderTopWidth: 1, borderTopColor: UI.border,
  },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 1 },
  navIcon: { width: 26, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  navIconOn: { backgroundColor: UI.tint },
  navGlyph: { fontSize: 10.5, lineHeight: 14, color: '#8CA0B8' },
  navGlyphOn: { color: UI.primary },
  navLabel: { color: '#8CA0B8', fontSize: 5.8, lineHeight: 8, fontWeight: '700' },
  navLabelOn: { color: UI.primaryDark },

  map: { flex: 1, backgroundColor: '#E3F0E6', borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#D3E5D7' },
  mapBlock: { position: 'absolute', backgroundColor: '#D5EADB', borderRadius: 6 },
  mapRoad: { position: 'absolute', height: 5, borderRadius: 3, backgroundColor: '#FFFFFF', opacity: 0.95 },
  routeSeg: { position: 'absolute', backgroundColor: UI.primary, borderRadius: 2, opacity: 0.85 },
  mapCenter: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  pinPulse: { position: 'absolute', width: 34, height: 34, borderRadius: 17, backgroundColor: UI.primary, opacity: 0.16 },
  pin: { width: 20, height: 20, borderRadius: 10, backgroundColor: UI.primary, borderWidth: 2.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', ...softShadow },
  pinDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#FFFFFF' },
  truckMark: { position: 'absolute', right: '16%', top: '34%', width: 24, height: 24, borderRadius: 8, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border, ...softShadow },
  truckEmoji: { fontSize: 12, lineHeight: 16 },

  locationCard: {
    flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: UI.surface,
    borderRadius: 12, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 8, paddingVertical: 6,
  },
  locationIcon: { width: 26, height: 26, borderRadius: 9, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  locationEmoji: { fontSize: 12, lineHeight: 16 },
  etaValue: { color: UI.primaryDark, fontSize: 10, lineHeight: 13, fontWeight: '800' },

  mapWrap: { flex: 1 },
  mapChips: { position: 'absolute', top: 6, left: 6, flexDirection: 'row', gap: 4 },
  mapChipOn: { backgroundColor: UI.primary, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2.5 },
  mapChipOnText: { color: '#FFFFFF', fontSize: 7, lineHeight: 10, fontWeight: '800' },
  mapChip: { backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2.5 },
  mapChipText: { color: UI.muted, fontSize: 7, lineHeight: 10, fontWeight: '800' },
  mapCard: {
    position: 'absolute', left: 6, right: 6, bottom: 6, gap: 5, backgroundColor: UI.surface,
    borderRadius: 12, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 8, paddingVertical: 6,
  },
  mapCardRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  mapHome: { width: 22, height: 22, borderRadius: 8, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  mapHomeGlyph: { color: UI.primaryDark, fontSize: 11, lineHeight: 14, fontWeight: '800' },
  linkSmall: { color: UI.primaryDark, fontSize: 7, lineHeight: 10, fontWeight: '800' },

  chipRow: { flexDirection: 'row', gap: 4 },
  chipOn: { backgroundColor: UI.primary, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  chipOnText: { color: '#FFFFFF', fontSize: 7, lineHeight: 10, fontWeight: '800' },
  chip: { backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  chipText: { color: UI.muted, fontSize: 7, lineHeight: 10, fontWeight: '700' },

  scheduleRow: {
    flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: UI.surface,
    borderRadius: 11, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 7, paddingVertical: 5,
  },
  dayBox: { width: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 2 },
  dayName: { fontSize: 6, lineHeight: 8, fontWeight: '800', letterSpacing: 0.4 },
  dayDate: { fontSize: 10.5, lineHeight: 13, fontWeight: '800' },
  typePill: { borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2, maxWidth: '42%' },
  typePillText: { fontSize: 6.5, lineHeight: 9, fontWeight: '800' },

  photoBox: {
    flex: 1, minHeight: 62, alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: UI.surface, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: UI.tintStrong,
  },
  photoEmoji: { fontSize: 18, lineHeight: 23 },
  photoLabel: { color: UI.muted, fontSize: 7.5, lineHeight: 10, fontWeight: '700' },
  reportRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: UI.surface, borderRadius: 11, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 8, paddingVertical: 6 },
  reportEmoji: { fontSize: 10, lineHeight: 13 },
  textLines: { gap: 4, backgroundColor: UI.surface, borderRadius: 11, borderWidth: 1, borderColor: UI.border, padding: 8 },
  textLine: { height: 4, borderRadius: 2, backgroundColor: '#E4EBF5' },
  ctaMock: { backgroundColor: UI.primary, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingVertical: 7 },
  ctaMockText: { color: '#FFFFFF', fontSize: 8.5, lineHeight: 11, fontWeight: '800' },

  noticeRow: {
    flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: UI.surface,
    borderRadius: 11, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 7, paddingVertical: 6,
  },
  noticeRowNew: { backgroundColor: UI.tint, borderColor: UI.tintStrong },
  noticeIcon: { width: 24, height: 24, borderRadius: 8, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: UI.border },
  noticeEmoji: { fontSize: 11, lineHeight: 15 },
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: UI.accent },

  promoCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: UI.primary,
    borderRadius: 13, paddingHorizontal: 10, paddingVertical: 8, overflow: 'hidden',
  },
  promoGlow: { position: 'absolute', width: 90, height: 90, borderRadius: 45, backgroundColor: UI.primaryBright, opacity: 0.5, top: -40, right: 10 },
  promoTag: { color: 'rgba(255,255,255,0.82)', fontSize: 6, lineHeight: 8, fontWeight: '800', letterSpacing: 0.8 },
  promoTitle: { color: '#FFFFFF', fontSize: 12, lineHeight: 15, fontWeight: '800', letterSpacing: -0.3 },
  promoMeta: { color: 'rgba(255,255,255,0.88)', fontSize: 7, lineHeight: 10, fontWeight: '600' },
  promoEmoji: { fontSize: 22, lineHeight: 28 },

  ratingCard: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: UI.surface, borderRadius: 11, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 8, paddingVertical: 6 },
  stars: { color: UI.accent, fontSize: 10, lineHeight: 13, letterSpacing: 0.5 },

  workCard: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: UI.surface, borderRadius: 11, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 8, paddingVertical: 6 },
  workTrack: { height: 4, borderRadius: 2, backgroundColor: '#E4EBF5', marginTop: 4, overflow: 'hidden' },
  workFill: { width: '65%', height: '100%', borderRadius: 2, backgroundColor: UI.primary },
  workValue: { color: UI.primaryDark, fontSize: 9, lineHeight: 12, fontWeight: '800' },

  helpRow: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: UI.surface, borderRadius: 11, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 7, paddingVertical: 5 },
  arrow: { color: UI.muted, fontSize: 14, lineHeight: 17, fontWeight: '800' },
  helpNote: { backgroundColor: UI.tint, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6 },
  helpNoteText: { color: UI.primaryDark, fontSize: 7.5, lineHeight: 10.5, fontWeight: '700' },

  doneCircle: { width: 38, height: 38, borderRadius: 19, backgroundColor: UI.tint, borderWidth: 2, borderColor: UI.primary, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginTop: 2 },
  doneCheck: { color: UI.primary, fontSize: 19, lineHeight: 24, fontWeight: '800' },
  doneTitle: { textAlign: 'center', color: UI.ink, fontSize: 12.5, lineHeight: 16, fontWeight: '800', letterSpacing: -0.3 },
  doneMeta: { textAlign: 'center', color: UI.muted, fontSize: 7.5, lineHeight: 10, fontWeight: '600' },
  doneList: { gap: 4, marginTop: 2 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: UI.surface, borderRadius: 10, borderWidth: 1, borderColor: UI.border, paddingHorizontal: 8, paddingVertical: 5 },
  doneTick: { width: 14, height: 14, borderRadius: 7, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  doneTickText: { color: UI.primaryDark, fontSize: 7.5, lineHeight: 10, fontWeight: '800' },
  doneItem: { color: UI.ink, fontSize: 8, lineHeight: 11, fontWeight: '700' },
});
