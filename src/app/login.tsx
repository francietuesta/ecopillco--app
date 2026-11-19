import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Field, Notice } from '@/components/ui/app-ui';
import { cardShadow, softShadow, UI } from '@/constants/theme';
import { type Role, useSession } from '@/lib/session';
import { assertRegistrationAvailable, supabase } from '@/lib/supabase';

type AuthMode = 'login' | 'register';

function registrationError(error: { code?: string; status?: number; message?: string }): string {
  const detail = (error.message || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  const suffix = detail ? ` Detalle tÃ©cnico: ${detail}` : '';
  switch (error.code) {
    case 'user_already_exists':
    case 'email_exists':
      return 'Este correo ya tiene una cuenta. Ve a Iniciar SesiÃ³n para ingresar.';
    case 'weak_password':
      return 'La contraseÃ±a no cumple los requisitos. Usa una mÃ¡s larga que combine mayÃºsculas, minÃºsculas, nÃºmeros y sÃ­mbolos.';
    case 'email_address_invalid':
      return 'Supabase no acepta este correo. Verifica que estÃ© escrito correctamente.';
    case 'signup_disabled':
      return 'El registro de nuevas cuentas estÃ¡ deshabilitado. Contacta a la municipalidad.';
    case 'email_provider_disabled':
      return 'El registro por correo estÃ¡ deshabilitado en Supabase. Contacta a la municipalidad para que lo habilite.';
    case 'email_address_not_authorized':
      return 'El servidor de correo solo permite enviar mensajes a direcciones autorizadas. La administraciÃ³n debe configurar el servicio SMTP de Supabase para registrar a otros usuarios.';
    case 'captcha_failed':
    case 'captcha_verification_failed':
      return 'Supabase estÃ¡ solicitando una verificaciÃ³n CAPTCHA que la app aÃºn no puede completar. Contacta a la administraciÃ³n para revisar esa configuraciÃ³n.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Se alcanzÃ³ el lÃ­mite de intentos. Espera unos minutos antes de volver a registrarte.';
    case 'unexpected_failure':
      return `Supabase no pudo completar el registro. La administraciÃ³n debe revisar los logs de Auth, el guardado del perfil en usuarios y el servicio de correo. (unexpected_failure)${suffix}`;
    default:
      if (error.status === 429) return 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
      if (error.status && error.status >= 500) return `El servidor no pudo completar el registro (HTTP ${error.status}).${suffix} La administraciÃ³n debe revisar los logs de Auth (GoTrue), el trigger handle_new_user y el servicio SMTP.`;
      const reference = error.code && /^[a-z0-9_]+$/i.test(error.code) ? error.code : error.status ? `HTTP ${error.status}` : 'AUTH_UNKNOWN';
      return `Supabase no pudo completar el registro. Contacta a la administraciÃ³n indicando esta referencia: ${reference}.`;
  }
}

// Roles disponibles al iniciar sesiÃ³n (los 3 roles)
const LOGIN_ROLES: { id: Role; title: string; icon: string; detail: string }[] = [
  { id: 'ciudadano', title: 'Ciudadano', icon: 'ðŸ‘¤', detail: 'Acceso a rutas y reportes' },
  { id: 'conductor', title: 'Conductor', icon: 'ðŸšš', detail: 'GestiÃ³n de recolecta y pesajes' },
  { id: 'administrativo', title: 'Administrador', icon: 'ðŸ›ï¸', detail: 'Operaciones y gestiÃ³n municipal' },
];

// Roles disponibles al crear cuenta (solo ciudadano y conductor)
const REGISTER_ROLES: { id: Role; title: string; icon: string; detail: string }[] = [
  { id: 'ciudadano', title: 'Ciudadano', icon: 'ðŸ‘¤', detail: 'Acceso a rutas y reportes' },
  { id: 'conductor', title: 'Conductor', icon: 'ðŸšš', detail: 'GestiÃ³n de recolecta y pesajes' },
];

// Credenciales de administrador permitidas (solo escritorio)
const ADMIN_CREDENTIALS = {
  email: 'francietusta@gmail.com',
  password: 'francie123#',
};

export default function LoginScreen() {
  const { signIn } = useSession();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dims = useWindowDimensions();
  const isDesktop = dims.width >= 1024;
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('ciudadano');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const registering = mode === 'register';
  const changeMode = (next: AuthMode) => {
    if (loading) return;
    setMode(next); setError(''); setSuccess(''); setPassword(''); setVisible(false);
    if (next === 'register' && role === 'administrativo') setRole('administrativo');
  };
  const submit = async () => {
    if (loading) return;
    setError(''); setSuccess('');
    
    // Verificar si son credenciales de admin para escritorio solo
    const isAdminLogin = !registering && 
      email.trim().toLowerCase() === ADMIN_CREDENTIALS.email && 
      password === ADMIN_CREDENTIALS.password &&
      isDesktop;
    
    // Si es login admin en escritorio, establecer sesiÃ³n y navegar al dashboard
    if (isAdminLogin) {
      setLoading(true);
      try {
        // Guardar credenciales de admin en sessionStorage para persistencia
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('ecoPillcoUser', JSON.stringify({ id: 'admin-desktop-demo', role: 'administrativo', name: 'Administrador Francie' }));
          sessionStorage.setItem('ecoPillcoRole', 'administrativo');
        }
        // Navegar directamente al dashboard de administrador
        router.push('/admin-dashboard');
        setSuccess('Inicio de sesiÃ³n como administrador (computadora) exitoso.');
      } catch (e) {
        setError('No se pudo iniciar sesiÃ³n.');
      }
      setLoading(false);
      return;
    }
    
    // LÃ³gica normal para roles no-admin o mÃ³vil
    if (registering && !name.trim()) { setError('Ingresa tu nombre completo para crear tu cuenta.'); return; }
    if (!email.trim() || !password.trim()) { setError(registering ? 'Completa tu correo y contraseÃ±a para registrarte.' : 'Ingresa tu correo y contraseÃ±a para continuar.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Escribe un correo electrÃ³nico vÃ¡lido.'); return; }
    if (registering && password.length < 8) { setError('Usa una contraseÃ±a de al menos 8 caracteres.'); return; }
    if (registering && role !== 'ciudadano' && role !== 'conductor') { setError('Elige un rol para crear tu cuenta (ciudadano o conductor).'); return; }
    setLoading(true);
    let accountCreated = false;
    try {
      if (!registering) { await signIn(email, password); return; }
      await assertRegistrationAvailable();
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error: signupError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        // The database trigger also uses these fields when email confirmation is enabled.
        options: {
          data: { nombre: name.trim(), rol: role },
          ...(Platform.OS === 'web' && typeof window !== 'undefined'
            ? { emailRedirectTo: `${window.location.origin}/login` } : {}),
        },
      });
      if (signupError) throw new Error(registrationError(signupError));
      if (!data.user || data.user.identities?.length === 0) {
        throw new Error('No pudimos completar el registro. Si este correo ya tiene una cuenta, ve a Iniciar SesiÃ³n; de lo contrario, revisa tu correo de confirmaciÃ³n.');
      }
      accountCreated = true;
      if (!data.session) {
        // Without a session, the client must not insert into usuarios anonymously.
        // The auth.users trigger saves the profile in the same registration transaction.
        setSuccess('Solicitud de registro recibida. Revisa tu correo y confirma tu cuenta si recibiste el enlace. DespuÃ©s inicia sesiÃ³n con el perfil que seleccionaste. Si ya tenÃ­as una cuenta, puedes ingresar con ella.');
        setMode('login'); setPassword(''); setVisible(false);
        return;
      }
      setSuccess('Â¡Cuenta creada correctamente! Estamos abriendo tu inicio.');
      // The session provider reads usuarios.rol and creates the default profile
      // if the signup trigger did not run, then opens the matching dashboard.
      await signIn(normalizedEmail, password, role);
    } catch (e) {
      if (accountCreated) {
        await supabase.auth.signOut().catch(() => undefined);
        setMode('login'); setPassword(''); setSuccess('');
      }
      setError(e instanceof Error ? e.message : 'No pudimos conectar. IntÃ©ntalo nuevamente.');
    }
    finally { setLoading(false); }
  };
  return <View style={styles.screen}>
    <KeyboardAvoidingView style={[styles.flex, { marginTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollContent, { paddingBottom: 44 + insets.bottom }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <View pointerEvents="none" style={styles.heroBlobA} />
            <View pointerEvents="none" style={styles.heroBlobB} />
            <View style={styles.brand}>
              <View style={styles.logo}><Text style={styles.logoText}>â™»</Text></View>
              <View>
                <Text style={styles.wordmark}>EcoPillco<Text style={{ color: '#C3F3D3' }}>.</Text></Text>
                <Text style={styles.brandSub}>Pillcomarca mÃ¡s limpia</Text>
              </View>
            </View>
            <Text style={styles.eyebrow}>TU CIUDAD, MÃS CERCA</Text>
            <Text style={styles.heading}>Un pequeÃ±o hÃ¡bito.{'\n'}Una ciudad mejor.</Text>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>ðŸ—‘ï¸  RecolecciÃ³n</Text>
              <Text style={styles.heroPillDivider}>Â·</Text>
              <Text style={styles.heroPillText}>ðŸ“  Reportes</Text>
              <Text style={styles.heroPillDivider}>Â·</Text>
              <Text style={styles.heroPillText}>ðŸŽ  Beneficios</Text>
            </View>
          </View>

          <View style={styles.sheet}>
            <View accessibilityRole="tablist" style={styles.tabs}>
              {([{ id: 'login', title: 'Iniciar SesiÃ³n' }, { id: 'register', title: 'Crear Cuenta' }] as const).map((tab) =>
                <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: mode === tab.id, disabled: loading }}
                  aria-selected={mode === tab.id} disabled={loading} onPress={() => changeMode(tab.id)}
                  style={[styles.tab, mode === tab.id && styles.tabSelected]}>
                  <Text type="smallBold" style={{ color: mode === tab.id ? '#FFFFFF' : UI.muted, textAlign: 'center', fontSize: 13 }}>{tab.title}</Text>
                </Pressable>)}
            </View>

            <View style={{ gap: 5 }}>
              <Text type="title">{registering ? 'Crea tu cuenta' : 'Bienvenido de vuelta'}</Text>
              <Text type="small" themeColor="textSecondary">
                {registering ? 'Ãšnete a EcoPillco y ayuda a mantener Pillcomarca mÃ¡s limpia.' : 'Inicia sesiÃ³n. Abriremos el panel del rol asignado a tu cuenta.'}
              </Text>
            </View>

            {success ? <Notice success>{success}</Notice> : null}

            {registering && <View style={styles.sectionHead}>
              <View style={styles.sectionIcon}><Text style={styles.sectionIconText}>ðŸ“‹</Text></View>
              <Text type="smallBold" style={styles.sectionLabel}>Datos obligatorios</Text>
            </View>}

            {registering && <Field label="Nombre completo" icon="ðŸ‘¤" placeholder="Tu nombre y apellidos" value={name} onChangeText={setName}
              autoComplete="name" autoCapitalize="words" textContentType="name" maxLength={150} editable={!loading} />}

            {registering && <Field label="Correo electrÃ³nico" icon="âœ‰ï¸" placeholder="tu@correo.com" value={email} onChangeText={setEmail}
              autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" editable={!loading} />}

            <Field label="ContraseÃ±a" icon="ðŸ”’" placeholder={registering ? 'Crea una contraseÃ±a segura' : 'Ingresa tu contraseÃ±a'} value={password}
              onChangeText={setPassword} secureTextEntry={!visible} autoComplete={registering ? 'new-password' : 'current-password'} editable={!loading}
              returnKeyType="go" onSubmitEditing={() => void submit()}
              right={<Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ocultar contraseÃ±a' : 'Mostrar contraseÃ±a'}
                hitSlop={8} onPress={() => setVisible(!visible)} style={styles.eye}>
                <Text style={styles.eyeText}>{visible ? 'ðŸ™ˆ' : 'ðŸ‘ï¸'}</Text></Pressable>} />

            {registering ? <Notice>Tu correo y contraseÃ±a serÃ¡n utilizados para crear tu cuenta como ciudadano o conductor. Usa al menos 8 caracteres.</Notice> : null}
            {error ? <Notice error>{error}</Notice> : null}

            <AppButton title={registering ? 'Crear cuenta' : 'Iniciar sesiÃ³n'} icon={registering ? 'âœ“' : 'â†’'}
              onPress={() => void submit()} loading={loading} />

            {registering ? null : (
              <Notice success>ðŸ›¡ï¸ Credenciales de administrador registradas: francietusta@gmail.com. Inicia sesiÃ³n desde un navegador de computadora (desktop) para acceso completo.</Notice>
            )}

            {registering && <View style={styles.sectionHead}>
              <View style={styles.sectionIcon}><Text style={styles.sectionIconText}>ðŸ“‹</Text></View>
              <Text type="smallBold" style={styles.sectionLabel}>Selecciona tu rol</Text>
            </View>}

            {registering && <View accessibilityRole="radiogroup" style={styles.roles}>
              {REGISTER_ROLES.map((r) => <Pressable key={r.id} disabled={loading} accessibilityRole="radio"
                accessibilityState={{ checked: role === r.id }} aria-checked={role === r.id}
                onPress={() => { setRole(r.id); setError(''); setSuccess(''); }}
                style={({ pressed }) => [styles.role, role === r.id && styles.roleSelected, pressed && { opacity: 0.85 }]}>
                <View style={[styles.roleIcon, role === r.id && styles.roleIconSelected]}><Text style={styles.roleEmoji}>{r.icon}</Text></View>
                <View style={styles.flex}>
                  <Text type="smallBold" style={{ color: role === r.id ? UI.primaryDark : UI.ink }}>{r.title}</Text>
                  <Text style={styles.roleDetail}>{r.detail}</Text>
                </View>
                <View style={[styles.radio, role === r.id && styles.radioSelected]}>{role === r.id && <View style={styles.dot} />}</View>
              </Pressable>)}
            </View>}

          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: UI.primary },
  flex: { flex: 1, minWidth: 0 },
  scroll: { flex: 1, backgroundColor: UI.background }, scrollContent: { paddingBottom: 44, flexGrow: 1 },

  hero: { backgroundColor: UI.primary, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 46, gap: 10, borderBottomLeftRadius: 34, borderBottomRightRadius: 34, overflow: 'hidden' },
  heroBlobA: { position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: UI.primaryBright, opacity: 0.5, top: -110, right: -50 },
  heroBlobB: { position: 'absolute', width: 130, height: 130, borderRadius: 65, backgroundColor: '#A7EFC1', opacity: 0.2, bottom: -50, left: 30 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 50, height: 50, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 17, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  logoText: { color: '#FFFFFF', fontSize: 30, lineHeight: 38 },
  wordmark: { fontSize: 23, lineHeight: 29, fontWeight: '800', letterSpacing: -0.8, color: '#FFFFFF' },
  brandSub: { color: 'rgba(255,255,255,0.82)', fontSize: 12, lineHeight: 17, fontWeight: '600' },
  eyebrow: { color: 'rgba(255,255,255,0.78)', fontSize: 10.5, fontWeight: '800', letterSpacing: 1.6, marginTop: 14 },
  heading: { color: '#FFFFFF', fontSize: 29, lineHeight: 36, fontWeight: '800', letterSpacing: -0.9 },
  heroPill: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4, alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  heroPillText: { color: '#FFFFFF', fontSize: 11, lineHeight: 16, fontWeight: '700' },
  heroPillDivider: { color: 'rgba(255,255,255,0.5)', fontSize: 11, lineHeight: 16 },

  sheet: { marginTop: -28, marginHorizontal: 12, backgroundColor: UI.surface, borderRadius: 28, padding: 20, gap: 16, ...cardShadow },
  tabs: { flexDirection: 'row', backgroundColor: UI.background, borderRadius: 16, padding: 4, gap: 4, borderWidth: 1, borderColor: UI.border },
  tab: { flex: 1, minHeight: 44, paddingHorizontal: 8, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  tabSelected: { backgroundColor: UI.primary, ...softShadow },

  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionIcon: { width: 26, height: 26, borderRadius: 9, backgroundColor: UI.tint, alignItems: 'center', justifyContent: 'center' },
  sectionIconText: { fontSize: 13, lineHeight: 18 },
  sectionLabel: { color: '#3F5C4C', fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },

  roles: { gap: 10 }, role: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 1.5, borderColor: UI.border, backgroundColor: UI.surface },
  roleSelected: { borderColor: UI.primary, backgroundColor: UI.tint },
  roleIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#F1F5F2', alignItems: 'center', justifyContent: 'center' },
  roleIconSelected: { backgroundColor: '#FFFFFF' },
  roleEmoji: { fontSize: 20, lineHeight: 26 },
  roleDetail: { fontSize: 11.5, lineHeight: 16, color: UI.muted, fontWeight: '600' },
  radio: { width: 21, height: 21, borderRadius: 11, borderWidth: 1.8, borderColor: '#CBD9CF', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: UI.primary }, dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: UI.primary },
  eye: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  eyeText: { fontSize: 17, lineHeight: 22 },
  help: { color: UI.muted, textAlign: 'center', fontSize: 11.5, lineHeight: 17 },
  footer: { alignItems: 'center', gap: 4, marginTop: 26 },
  footerText: { color: UI.muted, textAlign: 'center', fontSize: 9.5, letterSpacing: 1.2, fontWeight: '700' },
  footerLeaf: { fontSize: 15, lineHeight: 20 },
});
