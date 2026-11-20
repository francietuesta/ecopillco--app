import { useState } from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Text as RNText } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppScreen, AppButton, Badge, Card, EmptyState, Notice, SectionTitle } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { useSession } from '@/lib/session';

/**
 * Módulo 7: Centro de Ayuda y Tutoriales
 * Pantalla accesible desde el menú principal para Vecinos y Personal Operativo/Conductores.
 */
export default function HelpTutorialsScreen() {
  const { profile } = useSession();
  const isAdmin = profile?.role === 'administrativo';
  const isCitizen = profile?.role === 'ciudadano';
  const isCollector = profile?.role === 'conductor';

  const citizenOrAdmin = isCitizen || isAdmin;
  const collectorOnly = isCollector && !isAdmin;

  // Datos de las guías (calculados fuera del JSX para evitar problemas de compilador)
  const citizenGuides = citizenOrAdmin
    ? [
        {
          id: 1,
          title: 'Cómo separar residuos aprovechables',
          description: 'Guía paso a paso para clasificar plástico, papel, cartón, vidrio y metales en tus residuos domésticos.',
          icon: '🗑️',
          color: UI.primary,
        },
        {
          id: 2,
          title: 'Revisar cronograma distrital',
          description: 'Consulta los días y horarios de recolección selectiva para tu sector en Pillcomarca.',
          icon: '📅',
          color: UI.primaryBright,
        },
        {
          id: 3,
          title: 'Reportar un punto crítico en Alerta Residuos',
          description: 'Identifica y reporta acumulaciones de basura que obstruyen vías o generan riesgos sanitarios en tu sector.',
          icon: '⚠️',
          color: '#EF4444',
        },
      ]
    : [];

  const operativeGuides = collectorOnly
    ? [
        {
          id: 1,
          title: 'Iniciar y finalizar recorrido',
          description: 'Cómo dar inicio al turno de recolección y finalizarlo correctamente al terminar la ruta asignada.',
          icon: '🚛',
          color: UI.primary,
        },
        {
          id: 2,
          title: 'Registrar tipificación y pesaje en campo',
          description: 'Cómo tipificar los materiales aprovechables (plástico, papel, cartón, vidrio, metales) y registrar el peso en kg usando la app en campo.',
          icon: '⚖️',
          color: UI.primaryBright,
        },
        {
          id: 3,
          title: 'Reportar incidencias o evidencias fotográficas',
          description: 'Cómo reportar incidencias operativas y capturar evidencia fotográfica, incluso sin conexión.',
          icon: '📸',
          color: '#F59E0B',
        },
      ]
    : [];

  return (
    <AppScreen title="Centro de Ayuda y Tutoriales" subtitle="Pillcomarca · EcoPillco" back={false}>
      <ScrollView contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        <View style={styles.rootContainer}>
          <Text type="small" themeColor="textSecondary" style={styles.text}>
            Conectado como: {profile?.nombre || 'Vecino'} · {profile?.rol || 'Ciudadano'}
          </Text>

          <View style={styles.contentArea}>
            {citizenOrAdmin && citizenGuides.length > 0 ? (
              <>
                <SectionTitle title="Guías para Vecinos y Ciudadanos" />
                {citizenGuides.map((g) => (
                  <Card key={g.id} style={styles.guideCard}>
                    <View style={styles.guideHeader}>
                      <Text style={[styles.guideIcon, { color: g.color }]}>{g.icon}</Text>
                      <Text type="subtitle" style={styles.guideTitle}>{g.title}</Text>
                    </View>
                    <Text type="small" themeColor="textSecondary">{g.description}</Text>
                  </Card>
                ))}
              </>
            ) : null}

            {collectorOnly && operativeGuides.length > 0 ? (
              <>
                <SectionTitle title="Guías para Personal Operativo / Conductores" />
                {operativeGuides.map((g) => (
                  <Card key={g.id} style={styles.guideCard}>
                    <View style={styles.guideHeader}>
                      <Text style={[styles.guideIcon, { color: g.color }]}>{g.icon}</Text>
                      <Text type="subtitle" style={styles.guideTitle}>{g.title}</Text>
                    </View>
                    <Text type="small" themeColor="textSecondary">{g.description}</Text>
                  </Card>
                ))}
              </>
            ) : null}

            {isCitizen && !isAdmin && (
              <View style={styles.supportNotice}>
                <Text type="small" themeColor="textSecondary">
                  ¿Necesitas soporte técnico? Contacta a la Municipalidad de Pillcomarca.
                </Text>
              </View>
            )}

            {!isAdmin && isCollector && (
              <View style={styles.supportNotice}>
                <Text type="small" themeColor="textSecondary">
                  Evidencias fotográficas se guardan localmente y se sincronizan al restablecer la conexión.
                </Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  contentContainer: { padding: 20, paddingBottom: 40 },
  rootContainer: { flex: 1 },
  contentArea: { gap: 16 },
  text: { fontSize: 12, color: UI.muted },
  guideCard: {
    backgroundColor: UI.surface,
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
    shadowColor: '#0C3A23',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  guideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  guideIcon: { fontSize: 22, lineHeight: 28 },
  guideTitle: { fontSize: 16, fontWeight: '600', color: UI.ink },
  supportNotice: {
    backgroundColor: UI.backgroundElement,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    fontSize: 11,
  },
});