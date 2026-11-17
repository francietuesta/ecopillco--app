import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Field, Notice } from '@/components/ui/app-ui';
import { cardShadow, UI } from '@/constants/theme';
import { type Role, useSession } from '@/lib/session';

const roles: { id: Role; title: string; icon: string; detail: string }[] = [
  { id: 'ciudadano', title: 'Ciudadano', icon: '⌂', detail: 'Tu recolección, reportes y comunidad' },
  { id: 'conductor', title: 'Conductor', icon: '↗', detail: 'Tus rutas y jornada de recolección' },
  { id: 'administrativo', title: 'Administrador', icon: '▦', detail: 'Operaciones y gestión municipal' },
];

export default function LoginScreen() {
  const { signIn } = useSession();
  const [role, setRole] = useState<Role>('ciudadano');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    if (!email.trim() || !password) { setError('Ingresa tu correo y contraseña para continuar.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Escribe un correo electrónico válido.'); return; }
    setError(''); setLoading(true);
    try { await signIn(email, password, role); }
    catch (e) { setError(e instanceof Error ? e.message : 'No pudimos conectar. Inténtalo nuevamente.'); }
    finally { setLoading(false); }
  };
  return <SafeAreaView style={styles.screen}>
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.brand}><View style={styles.logo}><Text style={styles.logoText}>♻</Text></View>
          <View><Text style={styles.wordmark}>EcoPillco<Text style={{ color: UI.accent }}>.</Text></Text><Text type="small" themeColor="textSecondary">Pillcomarca más limpia</Text></View>
        </View>
        <View style={styles.intro}><Text style={styles.eyebrow}>TU CIUDAD, MÁS CERCA</Text>
          <Text style={styles.heading}>Un pequeño hábito.{ '\n' }Una ciudad mejor.</Text>
          <Text themeColor="textSecondary">Todo lo que necesitas para cuidar Pillcomarca, en un solo lugar.</Text>
        </View>
        <View style={styles.form}>
          <View><Text type="subtitle">Bienvenido a EcoPillco</Text><Text type="small" themeColor="textSecondary">Elige tu perfil e inicia sesión para continuar.</Text></View>
          <View accessibilityRole="radiogroup" style={styles.roles}>
            {roles.map((r) => <Pressable key={r.id} disabled={loading} accessibilityRole="radio"
              accessibilityState={{ checked: role === r.id }} aria-checked={role === r.id} onPress={() => { setRole(r.id); setError(''); }}
              style={({ pressed }) => [styles.role, role === r.id && styles.roleSelected, pressed && { opacity: 0.8 }]}>
              <View style={[styles.icon, role === r.id && { backgroundColor: '#D1FAE5' }]}><Text style={{ fontSize: 25, color: role === r.id ? UI.primary : UI.muted }}>{r.icon}</Text></View>
              <View style={styles.flex}><Text type="smallBold">{r.title}</Text><Text style={styles.roleDetail}>{r.detail}</Text></View>
              <View style={[styles.radio, role === r.id && styles.radioSelected]}>{role === r.id && <View style={styles.dot} />}</View>
            </Pressable>)}
          </View>
          <Field label="Correo electrónico" placeholder="tu@correo.com" value={email} onChangeText={setEmail}
            autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" editable={!loading} />
          <View style={{ gap: 8 }}><Field label="Contraseña" placeholder="Ingresa tu contraseña" value={password}
            onChangeText={setPassword} secureTextEntry={!visible} autoComplete="current-password" editable={!loading}
            returnKeyType="go" onSubmitEditing={() => void submit()} />
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setVisible(!visible)} style={{ alignSelf: 'flex-end', minHeight: 32 }}>
              <Text type="smallBold" style={{ color: UI.primary }}>{visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}</Text></Pressable>
          </View>
          {error ? <Notice error>{error}</Notice> : null}
          <AppButton title="Iniciar sesión  →" onPress={() => void submit()} loading={loading} />
          <Text type="small" style={styles.help}>Usa tu cuenta registrada. El acceso se valida con el rol asignado por la municipalidad.</Text>
        </View>
        <Text type="small" style={styles.footer}>MUNICIPALIDAD DISTRITAL DE PILLCOMARCA</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.background }, flex: { flex: 1, minWidth: 0 },
  content: { padding: 20, paddingTop: 32, paddingBottom: 28, gap: 28, flexGrow: 1 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 54, height: 54, backgroundColor: UI.primary, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  logoText: { color: '#FFFFFF', fontSize: 34, lineHeight: 42 },
  wordmark: { fontSize: 25, lineHeight: 32, fontWeight: '800', letterSpacing: -1 },
  intro: { gap: 12 }, eyebrow: { color: UI.primary, fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  heading: { fontSize: 31, lineHeight: 39, fontWeight: '800', letterSpacing: -1.1 },
  form: { backgroundColor: UI.surface, padding: 20, borderRadius: 20, gap: 18, ...cardShadow },
  roles: { gap: 10 }, role: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: UI.border },
  roleSelected: { borderColor: UI.accent, backgroundColor: UI.tint },
  icon: { width: 40, height: 44, borderRadius: 12, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
  roleDetail: { fontSize: 12, lineHeight: 18, color: UI.muted },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#D1D5DB', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: UI.primary }, dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: UI.primary },
  help: { color: UI.muted, textAlign: 'center', fontSize: 12, lineHeight: 18 },
  footer: { color: UI.muted, textAlign: 'center', fontSize: 10, letterSpacing: 1 },
});
