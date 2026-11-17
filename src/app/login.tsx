import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Field, Notice } from '@/components/ui/app-ui';
import { cardShadow, UI } from '@/constants/theme';
import { type Role, useSession } from '@/lib/session';
import { assertRegistrationAvailable, supabase } from '@/lib/supabase';

type AuthMode = 'login' | 'register';

function registrationError(error: { code?: string; status?: number }): string {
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
      return 'Supabase no pudo completar el registro. La administración debe revisar los logs de Auth, el guardado del perfil en usuarios y el servicio de correo. (unexpected_failure)';
    default:
      if (error.status === 429) return 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
      if (error.status && error.status >= 500) return `El servidor no pudo completar el registro (HTTP ${error.status}). La administración debe revisar los logs de Auth y el servicio de correo.`;
      const reference = error.code && /^[a-z0-9_]+$/i.test(error.code) ? error.code : error.status ? `HTTP ${error.status}` : 'AUTH_UNKNOWN';
      return `Supabase no pudo completar el registro. Contacta a la administración indicando esta referencia: ${reference}.`;
  }
}

const roles: { id: Role; title: string; icon: string; detail: string }[] = [
  { id: 'ciudadano', title: 'Ciudadano', icon: '⌂', detail: 'Tu recolección, reportes y comunidad' },
  { id: 'conductor', title: 'Conductor', icon: '↗', detail: 'Tus rutas y jornada de recolección' },
  { id: 'administrativo', title: 'Administrador', icon: '▦', detail: 'Operaciones y gestión municipal' },
];

export default function LoginScreen() {
  const { signIn } = useSession();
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
    if (next === 'register' && role === 'administrativo') setRole('ciudadano');
  };
  const submit = async () => {
    if (loading) return;
    setError(''); setSuccess('');
    if (registering && !name.trim()) { setError('Ingresa tu nombre completo para crear tu cuenta.'); return; }
    if (!email.trim() || !password.trim()) { setError(registering ? 'Completa tu correo y contraseña para registrarte.' : 'Ingresa tu correo y contraseña para continuar.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Escribe un correo electrónico válido.'); return; }
    if (registering && password.length < 8) { setError('Usa una contraseña de al menos 8 caracteres.'); return; }
    if (registering && role !== 'ciudadano' && role !== 'conductor') { setError('Elige Ciudadano o Conductor para crear tu cuenta.'); return; }
    setLoading(true);
    let accountCreated = false;
    try {
      if (!registering) { await signIn(email, password, role); return; }
      await assertRegistrationAvailable();
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error: signupError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        // The database trigger also uses these fields when email confirmation is enabled.
        options: { data: { nombre: name.trim(), rol: role } },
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
      const { data: existingProfile, error: profileReadError } = await supabase
        .from('usuarios').select('id').eq('id', data.user.id).maybeSingle();
      if (profileReadError) throw new Error('Tu cuenta fue creada, pero no pudimos verificar tu perfil. Contacta a la municipalidad para revisar el acceso a la tabla usuarios.');
      if (!existingProfile) {
        const { error: profileError } = await supabase.from('usuarios').insert({
          id: data.user.id, nombre: name.trim(), email: normalizedEmail, rol: role,
        }).select('id').single();
        if (profileError) throw new Error('Tu cuenta fue creada, pero no se pudo guardar tu perfil. Contacta a la municipalidad para completar el registro; no necesitas crear otra cuenta.');
      }
      setSuccess('¡Cuenta creada correctamente! Estamos abriendo tu inicio.');
      // Reuse the session provider to validate usuarios.rol and let the protected
      // navigator open the citizen or driver dashboard, just like regular login.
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
          <View accessibilityRole="tablist" style={styles.tabs}>
            {([{ id: 'login', title: 'Iniciar Sesión' }, { id: 'register', title: 'Crear Cuenta' }] as const).map((tab) =>
              <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: mode === tab.id, disabled: loading }}
                aria-selected={mode === tab.id} disabled={loading} onPress={() => changeMode(tab.id)}
                style={[styles.tab, mode === tab.id && styles.tabSelected]}>
                <Text type="smallBold" style={{ color: mode === tab.id ? UI.primary : UI.muted, textAlign: 'center' }}>{tab.title}</Text>
              </Pressable>)}
          </View>
          <View><Text type="subtitle">{registering ? 'Sé parte de EcoPillco' : 'Bienvenido a EcoPillco'}</Text><Text type="small" themeColor="textSecondary">{registering ? 'Crea tu cuenta y empieza a cuidar tu ciudad.' : 'Elige tu perfil e inicia sesión para continuar.'}</Text></View>
          {success ? <Notice>{success}</Notice> : null}
          {registering && <Field label="Nombre completo" placeholder="Tu nombre y apellidos" value={name} onChangeText={setName}
            autoComplete="name" autoCapitalize="words" textContentType="name" maxLength={150} editable={!loading} />}
          {registering && <Text type="smallBold">¿Cómo usarás EcoPillco?</Text>}
          <View accessibilityRole="radiogroup" style={styles.roles}>
            {roles.filter((r) => !registering || r.id !== 'administrativo').map((r) => <Pressable key={r.id} disabled={loading} accessibilityRole="radio"
              accessibilityState={{ checked: role === r.id }} aria-checked={role === r.id} onPress={() => { setRole(r.id); setError(''); setSuccess(''); }}
              style={({ pressed }) => [styles.role, role === r.id && styles.roleSelected, pressed && { opacity: 0.8 }]}>
              <View style={[styles.icon, role === r.id && { backgroundColor: '#D1FAE5' }]}><Text style={{ fontSize: 25, color: role === r.id ? UI.primary : UI.muted }}>{r.icon}</Text></View>
              <View style={styles.flex}><Text type="smallBold">{r.title}</Text><Text style={styles.roleDetail}>{r.detail}</Text></View>
              <View style={[styles.radio, role === r.id && styles.radioSelected]}>{role === r.id && <View style={styles.dot} />}</View>
            </Pressable>)}
          </View>
          <Field label="Correo electrónico" placeholder="tu@correo.com" value={email} onChangeText={setEmail}
            autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" editable={!loading} />
          <View style={{ gap: 8 }}><Field label="Contraseña" placeholder="Ingresa tu contraseña" value={password}
            onChangeText={setPassword} secureTextEntry={!visible} autoComplete={registering ? 'new-password' : 'current-password'} editable={!loading}
            returnKeyType="go" onSubmitEditing={() => void submit()} />
            <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setVisible(!visible)} style={{ alignSelf: 'flex-end', minHeight: 32 }}>
              <Text type="smallBold" style={{ color: UI.primary }}>{visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}</Text></Pressable>
          </View>
          {registering && <Text type="small" style={styles.help}>Usa al menos 8 caracteres. Combina letras, números y símbolos para una contraseña más segura.</Text>}
          {error ? <Notice error>{error}</Notice> : null}
          <AppButton title={registering ? 'Registrarme' : 'Iniciar sesión  →'} onPress={() => void submit()} loading={loading} />
          <Text type="small" style={styles.help}>{registering ? 'Puedes crear una cuenta de Ciudadano o Conductor. Las cuentas administrativas son asignadas por la municipalidad.' : 'Usa tu cuenta registrada. El acceso se valida con el rol asignado por la municipalidad.'}</Text>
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
  tabs: { flexDirection: 'row', backgroundColor: UI.background, borderRadius: 14, padding: 4, gap: 4 },
  tab: { flex: 1, minHeight: 46, padding: 10, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabSelected: { backgroundColor: UI.surface, ...cardShadow },
  roles: { gap: 10 }, role: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: UI.border },
  roleSelected: { borderColor: UI.accent, backgroundColor: UI.tint },
  icon: { width: 40, height: 44, borderRadius: 12, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
  roleDetail: { fontSize: 12, lineHeight: 18, color: UI.muted },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#D1D5DB', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: UI.primary }, dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: UI.primary },
  help: { color: UI.muted, textAlign: 'center', fontSize: 12, lineHeight: 18 },
  footer: { color: UI.muted, textAlign: 'center', fontSize: 10, letterSpacing: 1 },
});
