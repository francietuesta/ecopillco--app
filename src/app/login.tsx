import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, Field, Notice } from '@/components/ui/app-ui';
import { SelectField } from '@/components/ui/select-field';
import { cardShadow, softShadow, UI } from '@/constants/theme';
import { digitsOnly, maskBirthDate, parseBirthDate } from '@/lib/citizen-data';
import { useSession } from '@/lib/session';
import { assertRegistrationAvailable, supabase } from '@/lib/supabase';
import { DEFAULT_LOCATION, departmentOptions, districtOptions, provinceOptions } from '@/lib/ubigeo';

type AuthMode = 'login' | 'register';

/** Datos personales que se piden al ciudadano al crear su cuenta. */
type CitizenDetails = {
  dni: string;
  fechaNacimiento: string;
  telefono: string;
  departamento: string;
  provincia: string;
  distrito: string;
};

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
      return 'El registro de nuevas cuentas está deshabilitado. Contacta a la administración.';
    case 'email_provider_disabled':
      return 'El registro por correo está deshabilitado en Supabase. Contacta a la administración para que lo habilite.';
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

const accessRoles: { id: 'ciudadano' | 'conductor'; title: string; icon: string }[] = [
  { id: 'ciudadano', title: 'Ciudadano', icon: '👤' },
  { id: 'conductor', title: 'Conductor', icon: '🚛' },
];
/** Public self-registration only creates citizen accounts. */
const registrationRoles = accessRoles.filter((option) => option.id === 'ciudadano');

export default function LoginScreen() {
  const { profile, signIn, signInAsAdmin, verifyCode, cancelCode, pendingEmail } = useSession();
  const router = useRouter();
  const params = useLocalSearchParams<{ recuperar?: string }>();
  const insets = useSafeAreaInsets();
  const dims = useWindowDimensions();
  const isDesktop = dims.width >= 1024;
  const [mode, setMode] = useState<AuthMode>('login');
  const [step, setStep] = useState<'credentials' | 'code'>('credentials');
  const [recovering, setRecovering] = useState(params.recuperar === '1');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dni, setDni] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState<string>(DEFAULT_LOCATION.departamento);
  const [province, setProvince] = useState<string>(DEFAULT_LOCATION.provincia);
  const [district, setDistrict] = useState<string>(DEFAULT_LOCATION.distrito);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pendingRole, setPendingRole] = useState<'ciudadano' | 'conductor' | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const registering = !isDesktop && mode === 'register';
  // Al quedar la sesión lista: panel en escritorio, vista de conductor en móvil.
  useEffect(() => {
    if (!profile) return;
    if (profile.role === 'administrativo' || profile.role === 'supervisor') {
      if (isDesktop) router.replace('/admin-dashboard');
      return;
    }
    if (profile.role === 'conductor' || profile.role === 'cuadrilla') {
      router.replace('/collector-route');
    }
  }, [isDesktop, profile, router]);
  const changeMode = (next: AuthMode) => {
    if (loading) return;
    setMode(next); setError(''); setSuccess(''); setPassword(''); setVisible(false); setPendingRole(null);
    setDni(''); setBirthDate(''); setPhone('');
    setDepartment(DEFAULT_LOCATION.departamento);
    setProvince(DEFAULT_LOCATION.provincia);
    setDistrict(DEFAULT_LOCATION.distrito);
    setStep('credentials'); setCode('');
  };
  const verify = async () => {
    if (loading) return;
    setError(''); setLoading(true);
    try {
      await verifyCode(code);
      setSuccess('Verificación correcta. Abriendo tu cuenta…');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos verificar el código.');
    } finally { setLoading(false); }
  };
  const backToCredentials = async () => {
    if (loading) return;
    setLoading(true);
    try { await cancelCode(); } catch { /* la sesión temporal se cierra igual */ }
    finally { setStep('credentials'); setCode(''); setError(''); setSuccess(''); setLoading(false); }
  };
  const openRecovery = () => {
    if (loading) return;
    setRecovering(true);
    setMode('login');
    setRecoveryEmail(email.trim());
    setError('');
    setSuccess('');
    setPassword('');
    setVisible(false);
  };
  const backToLogin = () => {
    if (loading) return;
    setRecovering(false);
    setRecoveryEmail('');
    setError('');
    setSuccess('');
    setPassword('');
  };
  const sendRecovery = async () => {
    if (loading) return;
    setError('');
    setSuccess('');
    const cleanEmail = recoveryEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Escribe un correo electrónico válido.');
      return;
    }
    setLoading(true);
    try {
      const redirectTo = Platform.OS === 'web' && typeof window !== 'undefined'
        ? `${window.location.origin}/reset-password`
        : Linking.createURL('/reset-password');
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
      if (resetError) throw resetError;
      setSuccess(`Si existe una cuenta con ${cleanEmail}, te enviamos un enlace para crear una nueva contraseña. Revisa tu correo y la carpeta de spam.`);
    } catch (caught) {
      const resetError = caught as { code?: string; status?: number; message?: string } | null;
      let message = 'No pudimos enviar el correo de recuperación. Inténtalo de nuevo en unos minutos.';
      if (resetError?.status === 429 || resetError?.code === 'over_email_send_rate_limit' || resetError?.code === 'over_request_rate_limit') {
        message = 'Se enviaron demasiados correos en poco tiempo. Espera unos minutos antes de volver a intentarlo.';
      } else if (resetError?.code === 'email_provider_disabled') {
        message = 'El envío de correos está deshabilitado en Supabase. Contacta a la administración.';
      } else if (resetError?.code === 'email_address_not_authorized') {
        message = 'El servidor de correo no tiene autorizada esta dirección. La administración debe revisar el SMTP de Supabase.';
      } else if (/failed to fetch|network request failed|fetch failed/i.test(resetError?.message || '')) {
        message = 'No pudimos comunicarnos con el servidor de cuentas. Revisa tu conexión e inténtalo de nuevo.';
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };
  const submit = async (selectedRole: 'ciudadano' | 'conductor' = 'ciudadano') => {
    if (loading) return;
    setError(''); setSuccess('');

    // Escritorio: único acceso permitido, el del administrador municipal.
    if (isDesktop) {
      if (!email.trim() || !password.trim()) {
        setError('Ingresa tu correo y contraseña de administrador.');
        return;
      }
      setLoading(true);
      try {
        const result = await signInAsAdmin(email, password);
        if (result.status === 'code_sent') {
          setStep('code'); setCode('');
          setSuccess(`Enviamos un código de 6 dígitos a ${result.email}. Ingrésalo para entrar al panel.`);
        } else {
          setSuccess('Acceso concedido. Abriendo el panel administrativo…');
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo iniciar sesión.');
      } finally {
        setLoading(false);
      }
      return;
    }

    // Móvil: inicio de sesión y registro con Supabase.
    let citizen: CitizenDetails | null = null;
    if (registering) {
      if (!name.trim()) { setError('Ingresa tu nombre completo para crear tu cuenta.'); return; }
      const dniDigits = digitsOnly(dni, 8);
      if (!/^\d{8}$/.test(dniDigits)) { setError('Ingresa tu DNI de 8 dígitos.'); return; }
      const fechaNacimiento = parseBirthDate(birthDate);
      if (!fechaNacimiento) { setError('Ingresa una fecha de nacimiento válida con el formato DD/MM/AAAA.'); return; }
      const phoneDigits = digitsOnly(phone, 9);
      if (!/^9\d{8}$/.test(phoneDigits)) { setError('Ingresa tu teléfono celular de 9 dígitos, empezando por 9.'); return; }
      if (!department || !province || !district) { setError('Selecciona tu departamento, provincia y distrito.'); return; }
      citizen = {
        dni: dniDigits,
        fechaNacimiento,
        telefono: phoneDigits,
        departamento: department,
        provincia: province,
        distrito: district,
      };
    }
    if (!email.trim() || !password.trim()) { setError(registering ? 'Completa tu correo y contraseña para registrarte.' : 'Ingresa tu correo y contraseña para continuar.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Escribe un correo electrónico válido.'); return; }
    if (registering && password.length < 8) { setError('Usa una contraseña de al menos 8 caracteres.'); return; }
    setPendingRole(selectedRole);
    setLoading(true);
    let accountCreated = false;
    try {
      if (!registering) {
        const result = await signIn(email, password, selectedRole);
        if (result.status === 'code_sent') {
          setStep('code'); setCode('');
          setSuccess(`Enviamos un código de 6 dígitos a ${result.email}. Ingrésalo para completar el acceso.`);
        }
        return;
      }
      // Public signups can only create citizen accounts. Driver accounts are
      // created by the municipality from the admin dashboard.
      const signupRole = 'ciudadano' as const;
      setPendingRole(signupRole);
      await assertRegistrationAvailable();
      const normalizedEmail = email.trim().toLowerCase();
      const { data, error: signupError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        // The database trigger also uses these fields when email confirmation is enabled.
        options: {
          data: {
            nombre: name.trim(),
            rol: signupRole,
            ...(citizen ? {
              dni: citizen.dni,
              fecha_nacimiento: citizen.fechaNacimiento,
              telefono: citizen.telefono,
              departamento: citizen.departamento,
              provincia: citizen.provincia,
              distrito: citizen.distrito,
            } : {}),
          },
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
        setSuccess('Solicitud de registro recibida. Revisa tu correo y confirma tu cuenta si recibiste el enlace; ese es el único paso de verificación. Después podrás iniciar sesión directamente con tu correo y contraseña, sin códigos adicionales.');
        setMode('login'); setPassword(''); setVisible(false);
        return;
      }
      setSuccess('¡Cuenta creada correctamente! Estamos abriendo tu inicio.');
      // The session provider reads usuarios.rol and creates the default profile
      // if the signup trigger did not run, then opens the matching dashboard.
      const result = await signIn(normalizedEmail, password, signupRole);
      if (result.status === 'code_sent') {
        setStep('code'); setCode('');
        setSuccess(`¡Cuenta creada! Enviamos un código de 6 dígitos a ${result.email} para confirmar tu acceso.`);
      }
    } catch (e) {
      if (accountCreated) {
        await supabase.auth.signOut().catch(() => undefined);
        setMode('login'); setPassword(''); setSuccess('');
      }
      setError(e instanceof Error ? e.message : 'No pudimos conectar. Inténtalo nuevamente.');
    }
    finally { setLoading(false); setPendingRole(null); }
  };
  return <View style={styles.screen}>
    <KeyboardAvoidingView style={[styles.flex, { marginTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollContent, { paddingBottom: 44 + insets.bottom }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <View pointerEvents="none" style={styles.heroBlobA} />
            <View pointerEvents="none" style={styles.heroBlobB} />
            <View style={styles.brand}>
              <View style={styles.logo}><Image source={require('@/assets/images/logo-mark.png')} style={styles.logoImage} resizeMode="contain" accessibilityLabel="EcoPillco" /></View>
              <View>
                <Text style={styles.wordmark}>EcoPillco<Text style={{ color: '#FFB15C' }}>.</Text></Text>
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
            {!isDesktop && !recovering && <View accessibilityRole="tablist" style={styles.tabs}>
              {([{ id: 'login', title: 'Iniciar Sesión' }, { id: 'register', title: 'Crear Cuenta' }] as const).map((tab) =>
                <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: mode === tab.id, disabled: loading }}
                  aria-selected={mode === tab.id} disabled={loading} onPress={() => changeMode(tab.id)}
                  style={[styles.tab, mode === tab.id && styles.tabSelected]}>
                  <Text type="smallBold" style={{ color: mode === tab.id ? '#FFFFFF' : UI.muted, textAlign: 'center', fontSize: 13 }}>{tab.title}</Text>
                </Pressable>)}
            </View>}

            {success ? <Notice success>{success}</Notice> : null}

            {recovering ? <>
              <View style={{ gap: 5 }}>
                <Text type="title">Recuperar contraseña</Text>
                <Text type="small" themeColor="textSecondary">
                  Escribe tu correo y te enviaremos un enlace para crear una nueva contraseña. Sirve para ciudadanos, conductores y personal administrativo.
                </Text>
              </View>
              <Field label="Correo electrónico" icon="✉️" placeholder="tu@correo.com" value={recoveryEmail}
                onChangeText={setRecoveryEmail} autoCapitalize="none" autoCorrect={false}
                autoComplete="email" keyboardType="email-address" editable={!loading}
                returnKeyType="send" onSubmitEditing={() => void sendRecovery()} />
              {error ? <Notice error>{error}</Notice> : null}
              <AppButton title={loading ? 'Enviando…' : 'Enviar enlace de recuperación'} icon="📧" loading={loading}
                disabled={loading || !recoveryEmail.trim()} onPress={() => void sendRecovery()} />
              <AppButton title="Volver a iniciar sesión" variant="outline" disabled={loading} onPress={backToLogin} />
              <Text type="small" themeColor="textSecondary" style={styles.help}>
                Revisa también la carpeta de spam. Por seguridad, el enlace vence después de un tiempo; si expira, solicita otro.
              </Text>
            </> : null}

            {!recovering && step === 'code' ? <>
              <View style={{ gap: 5 }}>
                <Text type="title">Verificación en dos pasos</Text>
                <Text type="small" themeColor="textSecondary">
                  Por seguridad, el acceso de conductores y administradores pide un código adicional enviado a tu correo.
                </Text>
              </View>
              <View style={styles.codeBox}>
                <Text style={styles.codeIcon}>🔐</Text>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text type="smallBold">Código enviado a tu correo</Text>
                  <Text type="small" themeColor="textSecondary" numberOfLines={1}>{pendingEmail || email}</Text>
                </View>
              </View>
              <Field label="Código de 6 dígitos" icon="✉️" placeholder="123456" value={code}
                onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad" maxLength={6} editable={!loading}
                returnKeyType="go" onSubmitEditing={() => void verify()} />
              {error ? <Notice error>{error}</Notice> : null}
              <AppButton title="Verificar y entrar" icon="✅" onPress={() => void verify()}
                loading={loading} disabled={code.length < 6} />
              <AppButton title="Volver e intentar de nuevo" variant="outline" onPress={() => void backToCredentials()} disabled={loading} />
              <Text type="small" themeColor="textSecondary" style={styles.help}>
                Revisa también la carpeta de spam. El código vence en pocos minutos.
              </Text>
            </> : null}

            {!recovering && step !== 'code' ? <>

            <View style={{ gap: 5 }}>
              <Text type="title">{isDesktop ? 'Acceso administrador' : registering ? 'Crea tu cuenta' : 'Bienvenido de vuelta'}</Text>
              <Text type="small" themeColor="textSecondary">
                {isDesktop
                  ? 'Solo personal autorizado. El panel de administración se abre únicamente desde una computadora.'
                  : registering ? 'Elige el tipo de cuenta que necesitas y completa tus datos.' : 'Elige cómo quieres entrar a EcoPillco.'}
              </Text>
            </View>

            {registering && <View style={styles.sectionHead}>
              <View style={styles.sectionIcon}><Text style={styles.sectionIconText}>📋</Text></View>
              <Text type="smallBold" style={styles.sectionLabel}>Datos obligatorios</Text>
            </View>}

            {registering && <Field label="Nombre completo" icon="👤" placeholder="Tu nombre y apellidos" value={name} onChangeText={setName}
              autoComplete="name" autoCapitalize="words" textContentType="name" maxLength={150} editable={!loading} />}

            {registering && <Field label="DNI" icon="🪪" placeholder="12345678" value={dni}
              onChangeText={(value) => setDni(digitsOnly(value, 8))}
              keyboardType="number-pad" maxLength={8} editable={!loading}
              hint="8 dígitos, sin espacios ni guiones." />}

            {registering && <Field label="Fecha de nacimiento" icon="🎂" placeholder="DD/MM/AAAA" value={birthDate}
              onChangeText={(value) => setBirthDate(maskBirthDate(value))}
              keyboardType="number-pad" maxLength={10} editable={!loading}
              hint="Escribe el día, el mes y el año." />}

            {registering && <Field label="Teléfono celular" icon="📱" placeholder="987654321" value={phone}
              onChangeText={(value) => setPhone(digitsOnly(value, 9))}
              keyboardType="phone-pad" maxLength={9} editable={!loading}
              autoComplete="tel" textContentType="telephoneNumber"
              hint="9 dígitos, empieza por 9." />}

            {registering && <View style={styles.sectionHead}>
              <View style={styles.sectionIcon}><Text style={styles.sectionIconText}>🏠</Text></View>
              <Text type="smallBold" style={styles.sectionLabel}>¿Dónde vives?</Text>
            </View>}

            {registering && <SelectField label="Departamento" icon="🗺️" value={department}
              options={departmentOptions()} disabled={loading}
              onChange={(value) => { setDepartment(value); setProvince(''); setDistrict(''); }} />}

            {registering && <SelectField label="Provincia" icon="🏙️" value={province}
              options={provinceOptions(department)} disabled={loading || !department}
              placeholder={department ? 'Selecciona tu provincia' : 'Elige primero el departamento'}
              onChange={(value) => { setProvince(value); setDistrict(''); }} />}

            {registering && <SelectField label="Distrito" icon="📍" value={district}
              options={districtOptions(department, province)} disabled={loading || !province}
              placeholder={province ? 'Selecciona tu distrito' : 'Elige primero la provincia'}
              onChange={setDistrict} />}

            <Field label="Correo electrónico" icon="✉️" placeholder="tu@correo.com" value={email} onChangeText={setEmail}
              autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" editable={!loading} />

            <Field label="Contraseña" icon="🔒" placeholder={registering ? 'Crea una contraseña segura' : 'Ingresa tu contraseña'} value={password}
              onChangeText={setPassword} secureTextEntry={!visible} autoComplete={registering ? 'new-password' : 'current-password'} editable={!loading}
              returnKeyType="go" onSubmitEditing={() => void submit()}
              right={<Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                hitSlop={8} onPress={() => setVisible(!visible)} style={styles.eye}>
                <Text style={styles.eyeText}>{visible ? '🙈' : '👁️'}</Text></Pressable>} />

            {!registering ? <Pressable accessibilityRole="button" accessibilityLabel="He olvidado mi contraseña"
              disabled={loading} onPress={openRecovery}
              style={({ pressed }) => [styles.forgot, pressed && { opacity: 0.7 }]}>
              <Text style={styles.forgotText}>He olvidado mi contraseña</Text>
            </Pressable> : null}

            {registering ? <Notice>
              Crea tu cuenta como ciudadano. Las cuentas de conductor las crea la administración desde el panel administrativo.
              Tus datos personales se guardan para tu registro en el servicio y solo los ve el personal autorizado.
              Usa al menos 8 caracteres en la contraseña.
            </Notice> : null}
            {error ? <Notice error>{error}</Notice> : null}

            {isDesktop ? (
              <View style={styles.roleButtons}>
                <AppButton title="Iniciar sesión como administrador" icon="🏛️" disabled={loading} loading={loading} onPress={() => void submit()} />
              </View>
            ) : (
              <View style={styles.roleButtons}>
                {(registering ? registrationRoles : accessRoles).map((option) => <AppButton key={option.id}
                  title={`${registering ? 'Crear cuenta' : 'Iniciar sesión'} como ${option.title}`}
                  icon={option.icon}
                  variant={option.id === 'conductor' ? 'secondary' : 'primary'}
                  disabled={loading}
                  loading={loading && pendingRole === option.id}
                  onPress={() => void submit(option.id)} />)}
              </View>
            )}


            <Text type="small" style={styles.help}>
              {isDesktop
                ? 'Acceso exclusivo del panel administrativo. La vista de conductor solo está disponible en la app del celular; el código de 6 dígitos llega al correo de la cuenta.'
                : registering ? 'La cuenta se creará como ciudadano y solo en ese momento se envía la confirmación a tu correo. Después podrás ingresar directo con tu contraseña.' :
                  'El ciudadano entra directo con su correo y contraseña. El conductor confirma con un código de 6 dígitos enviado a su correo. Las cuentas de cuadrilla ingresan con la opción Conductor.'}
            </Text>
            </> : null}
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>ECOPILLCO · PILLCO MARCA</Text>
            <Pressable accessibilityRole="link" accessibilityLabel="Política de privacidad"
              hitSlop={8} onPress={() => router.push('/privacy')} style={({ pressed }) => pressed && { opacity: 0.7 }}>
              <Text style={styles.footerLink}>Política de privacidad</Text>
            </Pressable>
            <Text style={styles.footerLeaf}>🌿</Text>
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
  heroBlobB: { position: 'absolute', width: 130, height: 130, borderRadius: 65, backgroundColor: '#F9BE72', opacity: 0.32, bottom: -50, left: 30 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 50, height: 50, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 17, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  logoImage: { width: 40, height: 40 },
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
  sectionLabel: { color: '#3B4F68', fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
  codeBox: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: UI.input, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12 },
  codeIcon: { fontSize: 22, lineHeight: 28 },

  roleButtons: { gap: 10 },
  forgot: { alignSelf: 'flex-end', paddingVertical: 2 },
  forgotText: { color: UI.primaryDark, fontSize: 12.5, fontWeight: '700', textDecorationLine: 'underline' },
  eye: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  eyeText: { fontSize: 17, lineHeight: 22 },
  help: { color: UI.muted, textAlign: 'center', fontSize: 11.5, lineHeight: 17 },
  footer: { alignItems: 'center', gap: 4, marginTop: 26 },
  footerText: { color: UI.muted, textAlign: 'center', fontSize: 9.5, letterSpacing: 1.2, fontWeight: '700' },
  footerLink: { color: UI.primaryDark, textAlign: 'center', fontSize: 11.5, fontWeight: '700', textDecorationLine: 'underline' },
  footerLeaf: { fontSize: 15, lineHeight: 20 },
});
