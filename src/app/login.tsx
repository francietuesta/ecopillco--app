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
  const suffix = detail ? ` Detalle técnico: ${detail}` : '';
  switch (error.code) {
    case 'user_already_exists':
    case 'email_exists':
      return 'Este correo ya tiene una cuenta. Ve a Iniciar Sesión para ingresar.';
    case 'weak_password':
      return 'La contraseña no cumple los requisitos. Usa una más larga que combine mayúsculas, minúsculas, números y símbolos.';
    case 'email_address_invalid':
      return 'Supabase no acepta este correo. Verifica que esté escrito correctamente.';
    case 'signup_disabled':
      return 'El registro de nuevas cuentas está deshabilitado. Contacta a la municipalidad.';
    case 'email_provider_disabled':
      return 'El registro por correo está deshabilitado en Supabase. Contacta a la municipalidad para que lo habilite.';
    case 'email_address_not_authorized':
      return 'El servidor de correo solo permite enviar mensajes a direcciones autorizadas. La administración debe configurar el servicio SMTP de Supabase para registrar a otros usuarios.';
    case 'captcha_failed':
    case 'captcha_verification_failed':
      return 'Supabase está solicitando una verificación CAPTCHA que la app aún no puede completar. Contacta a la administración para revisar esa configuración.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Se alcanzó el límite de intentos. Espera unos minutos antes de volver a registrarte.';
    case 'unexpected_failure':
      return `Supabase no pudo completar el registro. La administración debe revisar los logs de Auth, el guardado del perfil en usuarios y el servicio de correo. (unexpected_failure)${suffix}`;
    default:
      if (error.status === 429) return 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
      if (error.status && error.status >= 500) return `El servidor no pudo completar el registro (HTTP ${error.status}).${suffix} La administración debe revisar los logs de Auth (GoTrue), el trigger handle_new_user y el servicio SMTP.`;
      const reference = error.code && /^[a-z0-9_]+$/i.test(error.code) ? error.code : error.status ? `HTTP ${error.status}` : 'AUTH_UNKNOWN';
      return `Supabase no pudo completar el registro. Contacta a la administración indicando esta referencia: ${reference}.`;
  }
}

// Roles disponibles al iniciar sesión (los 3 roles)
const LOGIN_ROLES: { id: Role; title: string; icon: string; detail: string }[] = [
  { id: 'ciudadano', title: 'Ciudadano', icon: '👤', detail: 'Acceso a rutas y reportes' },
  { id: 'conductor', title: 'Conductor', icon: '🚚', detail: 'Gestión de recolecta y pesajes' },
  { id: 'administrativo', title: 'Administrador', icon: '🏛️', detail: 'Operaciones y gestión municipal' },
];

// Roles disponibles al crear cuenta (solo ciudadano y conductor)
const REGISTER_ROLES: { id: Role; title: string; icon: string; detail: string }[] = [
  { id: 'ciudadano', title: 'Ciudadano', icon: '👤', detail: 'Acceso a rutas y reportes' },
  { id: 'conductor', title: 'Conductor', icon: '🚚', detail: 'Gestión de recolecta y pesajes' },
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
    
    // Si es login admin en escritorio, establecer sesión y navegar al dashboard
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
        setSuccess('Inicio de sesión como administrador (computadora) exitoso.');
      } catch (e) {
        setError('No se pudo iniciar sesión.');
      }
      setLoading(false);
      return;
    }
    
    // Lógica normal para roles no-admin o móvil
    if (registering && !name.trim()) { setError('Ingresa tu nombre completo para crear tu cuenta.'); return; }
    if (!email.trim() || !password.trim()) { setError(registering ? 'Completa tu correo y contraseña para registrarte.' : 'Ingresa tu correo y contraseña para continuar.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Escribe un correo electrónico válido.'); return; }
    if (registering && password.length < 8) { setError('Usa una contraseña de al menos 8 caracteres.'); return; }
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
        throw new Error('No pudimos completar el registro. Si este correo ya tiene una cuenta, ve a Iniciar Sesión; de lo contrario, revisa tu correo de confirmación.');
      }
      accountCreated = true;
      if (!data.session) {
        // Without a session, the client must not insert into usuarios anonymously.
        // The auth.users trigger saves the profile in the same registration transaction.
        setSuccess('Solicitud de registro recibida. Revisa tu correo y confirma tu cuenta si recibiste el enlace. Después inicia sesión con el perfil que seleccionaste. Si ya tenías una cuenta, puedes ingresar con ella.');
        setMode('login'); setPassword(''); setVisible(false);
        return;
      }
      setSuccess('¡Cuenta creada correctamente! Estamos abriendo tu inicio.');
      // The session provider reads usuarios.rol and creates the default profile
      // if the signup trigger did not run, then opens the matching dashboard.
      await signIn(normalizedEmail, password, role);
    } catch (e) {
      if (accountCreated) {
        await supabase.auth.signOut().catch(() => undefined);
        setMode('login'); setPassword(''); setSuccess('');
      }
      setError(e instanceof Error ? e.message : 'No pudimos conectar. Inténtalo nuevamente.');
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
              <View style={styles.logo}><Text style={styles.logoText}>♻</Text></View>
              <View>
                <Text style={styles.wordmark}>EcoPillco<Text style={{ color: '#C3F3D3' }}>.</Text></Text>
                <Text style={styles.brandSub}>Pillcomarca más limpia</Text>
              </View>
            </View>
            <Text style={styles.eyebrow}>TU CIUDAD, MÁS CERCA</Text>
            <Text style={styles.heading}>Un pequeño hábito.{'\n'}Una ciudad mejor.</Text>
            <View style={styles.heroPill}>
              <Text style={styles.heroPillText}>🗑️  Recolección</Text>
              <Text style={styles.heroPillDivider}>·</Text>
              <Text style={styles.heroPillText}>📍  Reportes</Text>
              <Text style={styles.heroPillDivider}>·</Text>
              <Text style={styles.heroPillText}>🎁  Beneficios</Text>
            </View>
          </View>

          <View style={styles.sheet}>
            <View accessibilityRole="tablist" style={styles.tabs}>
              {([{ id: 'login', title: 'Iniciar Sesión' }, { id: 'register', title: 'Crear Cuenta' }] as const).map((tab) =>
                <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: mode === tab.id, disabled: loading }}
                  aria-selected={mode === tab.id} disabled={loading} onPress={() => changeMode(tab.id)}
                  style={[styles.tab, mode === tab.id && styles.tabSelected]}>
                  <Text type="smallBold" style={{ color: mode === tab.id ? '#FFFFFF' : UI.muted, textAlign: 'center', fontSize: 13 }}>{tab.title}</Text>
                </Pressable>)}
            </View>

            <View style={{ gap: 5 }}>
              <Text type="title">{registering ? 'Crea tu cuenta' : 'Bienvenido de vuelta'}</Text>
              <Text type="small" themeColor="textSecondary">
                {registering ? 'Únete a EcoPillco y ayuda a mantener Pillcomarca más limpia.' : 'Inicia sesión. Abriremos el panel del rol asignado a tu cuenta.'}
              </Text>
            </View>

            {success ? <Notice success>{success}</Notice> : null}

            {registering && <View style={styles.sectionHead}>
              <View style={styles.sectionIcon}><Text style={styles.sectionIconText}>📋</Text></View>
              <Text type="smallBold" style={styles.sectionLabel}>Datos obligatorios</Text>
            </View>}

            {registering && <Field label="Nombre completo" icon="👤" placeholder="Tu nombre y apellidos" value={name} onChangeText={setName}
              autoComplete="name" autoCapitalize="words" textContentType="name" maxLength={150} editable={!logging} />}

            {registering && <Field label="Correo electrónico" icon="✉️" placeholder="tu@correo.com" value={email} onChangeText={setEmail}
              autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" editable={!logging} />}

            <Field label="Contraseña" icon="🔒" placeholder={registering ? 'Crea una contraseña segura' : 'Ingresa tu contraseña'} value={password}
              onChangeText={setPassword} secureTextEntry={!visible} autoComplete={registering ? 'new-password' : 'current-password'} editable={!loading}
              returnKeyType="go" onSubmitEditing={() => void submit()}
              right={<Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                hitSlop={8} onPress={() => setVisible(!visible)} style={styles.eye}>
                <Text style={styles.eyeText}>{visible ? '🙈' : '👁️'}</Text></Pressable>} />

            {registering ? <Notice>Tu correo y contraseña serán utilizados para crear tu cuenta como ciudadano o conductor. Usa al menos 8 caracteres.</Notice> : null}
            {error ? <Notice error>{error}</Notice> : null}

            <AppButton title={registering ? 'Crear cuenta' : 'Iniciar sesión'} icon={registering ? '✓' : '→'}
              onPress={() => void submit()} loading={loading} />

            {registering ? null : (
              <Notice success>🛡️ Credenciales de administrador registradas: francietusta@gmail.com. Inicia sesión desde un navegador de computadora (desktop) para acceso completo.</Notice>
            )}

            {registering && <View style={styles.sectionHead}>
              <View style={styles.sectionIcon}><Text style={styles.sectionIconText}>📋</Text></View>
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

            </ScrollView>
        </KeyboardAvoidingView>
      </View>
