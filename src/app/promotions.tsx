import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Chips, CitizenNav, EmptyState } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';

const promotions = [
  { id: 1, store: 'EcoMarket Los Pinos', district: 'Pillcomarca', category: 'Comercios', discount: '15% OFF', description: 'En productos ecológicos y biodegradables.', validity: 'Hasta el 31 de mayo de 2026', code: 'ECO-PINOS-15' },
  { id: 2, store: 'LavaCar El Trébol', district: 'Pillcomarca', category: 'Servicios', discount: '20% OFF', description: 'Lavado ecológico vehicular con ahorro de agua.', validity: 'Hasta el 25 de mayo de 2026', code: 'TREBOL-20OFF' },
  { id: 3, store: 'Feria Verde Municipal', district: 'Huánuco', category: 'Eventos', discount: 'Ingreso libre', description: 'Intercambia botellas plásticas por plantas y abono orgánico.', validity: '20 de mayo de 2026', code: 'FERIA-VERDE-2026' },
  { id: 4, store: 'Café Orgánico Pillco', district: 'Pillcomarca', category: 'Comercios', discount: '10% OFF', description: 'En bebidas calientes presentando tu constancia de reciclaje.', validity: 'Hasta el 30 de junio de 2026', code: 'CAFE-VERDE-10' },
];
type Promotion = typeof promotions[number];
export default function PromotionsScreen() {
  const [district, setDistrict] = useState('Pillcomarca');
  const [filter, setFilter] = useState('Todas');
  const [selected, setSelected] = useState<Promotion | null>(null);
  const visible = promotions.filter((p) => p.district === district && (filter === 'Todas' || p.category === filter));
  return <AppScreen title="Beneficios verdes" subtitle="Pequeñas acciones, grandes recompensas" back={false} footer={<CitizenNav active="Beneficios" />}>
    <Card style={{ backgroundColor: UI.tint }}><Badge>Comunidad EcoPillco</Badge><Text type="title">Cuidar tu ciudad{ '\n' }vale mucho.</Text><Text type="small" themeColor="textSecondary">Conoce los comercios e iniciativas que apoyan el reciclaje.</Text></Card>
    <Text type="smallBold">Explora por distrito</Text><Chips values={['Pillcomarca', 'Amarilis', 'Huánuco', 'Cayhuayna']} value={district} onChange={setDistrict} />
    <Chips values={['Todas', 'Comercios', 'Servicios', 'Eventos']} value={filter} onChange={setFilter} />
    <Badge tone="gray">Catálogo de referencia · consulta la vigencia</Badge>
    {visible.length ? visible.map((promo) => <Card key={promo.id}>
      <Badge>{promo.category}</Badge><Text style={styles.discount}>{promo.discount}</Text><Text type="subtitle">{promo.store}</Text>
      <Text type="small" themeColor="textSecondary">{promo.description}</Text><Text type="small" themeColor="textSecondary">{promo.validity}</Text>
      <AppButton title="Ver beneficio  →" secondary onPress={() => setSelected(promo)} />
    </Card>) : <EmptyState title="Pronto habrá más beneficios" description="No hay resultados para este distrito y categoría. Explora otra selección." />}
    <Modal visible={!!selected} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
      <View style={styles.overlay}><ScrollView contentContainerStyle={styles.modalScroll}>
        <Card style={styles.modal}><Badge>Beneficio EcoPillco</Badge><Text style={styles.discount}>{selected?.discount}</Text>
          <Text type="subtitle">{selected?.store}</Text><Text themeColor="textSecondary">{selected?.description}</Text>
          <View style={styles.code}><Text type="small" themeColor="textSecondary">Código del beneficio</Text><Text selectable type="smallBold">{selected?.code}</Text></View>
          <Text type="small" themeColor="textSecondary">{selected?.validity}. Confirma las condiciones y vigencia con el comercio antes de usarlo.</Text>
          <AppButton title="Entendido" onPress={() => setSelected(null)} />
        </Card></ScrollView></View>
    </Modal>
  </AppScreen>;
}
const styles = StyleSheet.create({
  discount: { fontSize: 32, lineHeight: 40, color: UI.primary, fontWeight: '800', letterSpacing: -1 },
  overlay: { flex: 1, backgroundColor: 'rgba(17,24,39,0.4)' },
  modalScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  modal: { width: '100%', maxWidth: 440, gap: 20 },
  code: { padding: 20, borderWidth: 1, borderStyle: 'dashed', borderColor: UI.accent, backgroundColor: UI.tint, borderRadius: 16, gap: 8 },
});
