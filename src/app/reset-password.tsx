import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { ThemedText as Text } from '@/components/themed-text';
import { AppButton, AppScreen, Badge, Card, Field, Notice } from '@/components/ui/app-ui';
import { UI } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

type RecoveryState = 'checking' | 'ready' | 'missing' | 'error';

function parseParams(value: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const part of value.split('&')) {
    if (!part) continue;
    const [rawKey, ...rest] = part.split('=');
    const key = decodeURIComponent(rawKey.replace(/\+/g, ' '));
    result[key] = decodeURIComponent(rest.join('=').replace(/\+/g, ' '));
  }
  return result;
}

/**
 * Toma los parámetros del enlace de recuperación (código PKCE, token_hash o
 * tokens del flujo implícito). En web, Supabase ya canjea el código al crear el
 * cliente con detectSessionInUrl; en móvil lo hacemos aquí al abrir el deep link.
 */
async function absorbRecoveryUrl(url: string): Promise<{ handled: boolean; error?: string }> {
  try {
    const hashIndex = url.indexOf('#');
    const queryIndex = url.indexOf('?');
    const hash = hashIndex >= 0 ? parseParams(url.slice(hashIndex + 1)) : {};
    const queryEnd = hashIndex > queryIndex && queryIndex >= 0 ? hashIndex : undefined;
    const query = queryIndex >= 0 ? parseParams(url.slice(queryIndex + 1, queryEnd)) : {};
    const errorDescription = query.error_description || hash.error_description;
    if (errorDescription) return { handled: true, error: errorDescription };
    const tokenHash = query.token_hash;
    const type = query.type;
    if (tokenHash && (!type || type === 'recovery')) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
      if (error) return { handled: true, error: 'El enlace no es válido o ya venció.' };
      return { handled: true };
    }
    const accessToken = hash.access_token || query.access_token;
    const refreshToken = hash.refresh_token || query.refresh_token;
    if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (error) return { handled: true, error: 'El enlace no es válido o ya venció.' };
      return { handled: true };
    }
    const code = query.code;
    if (code) {
      if (Platform.OS !== 'web') {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) return { handled: true, error: 'El enlace no es válido o ya venció.' };
      }
      return { handled: true };
    }
    return { handled: false };
  } catch {
    return { handled: true, error: 'El enlace no es válido o ya venció.' };
  }
}

export default function ResetPasswordScreen() {
  const [status, setStatus] = useState<RecoveryState>('checking');
  const [linkError, setLinkError] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [done, setDone] = useState(false);
  const handled = useRef(false);

  useEffect(() => {
    let active = true;
    let recoveryError = '';
    const finish = (next: RecoveryState, message = '') => {
      if (!active) return;
      setStatus(next);
      if (message) setLinkError(message);
    };

    const absorb = async (url: string | null | undefined) => {
      if (!url || handled.current) return;
      const result = await absorbRecoveryUrl(url);
      if (result.handled) {
        handled.current = true;
        recoveryError = result.error || '';
      }
    };

    const waitForSession = async (): Promise<boolean> => {
      for (let attempt = 0; attempt < 20; attempt++) {
        const { data } = await supabase.auth.getSession();
        if (data.session) return true;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      return false;
    };

    const subscription = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') handled.current = true;
    }).data.subscription;

    void (async () => {
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') await absorb(window.location.href);
      } else {
        try {
          await absorb(await Linking.getInitialURL());
        } catch { /* seguimos con la sesión actual */ }
      }
      const hasSession = await waitForSession();
      if (!active) return;
      if (hasSession) { finish('ready'); return; }
      if (handled.current) {
        finish('error', recoveryError || 'El enlace no es válido o ya venció.');
        return;
      }
      finish('missing');
    })();

    const listener = Platform.OS !== 'web'
      ? Linking.addEventListener('url', ({ url }) => {
        void absorb(url).then(async () => {
          if (!active) return;
          if (recoveryError) { finish('error', recoveryError); return; }
          if (await waitForSession()) finish('ready');
        });
      })
      : null;

    return () => {
      active = false;
      listener?.remove();
      subscription.unsubscribe();
    };
  }, []);

  const save = async () => {
    if (saving) return;
    setFormError('');
    if (password.length < 8) {
      setFormError('Usa una contraseña de al menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setFormError('Las contraseñas no coinciden.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await supabase.auth.signOut().catch(() => undefined);
      setDone(true);
      setPassword('');
      setConfirm('');
    } catch (caught) {
      const err = caught as { code?: string; message?: string } | null;
      if (err?.code === 'weak_password' || /weak|password should|password is known/i.test(err?.message || '')) {
        setFormError('La contraseña no cumple los requisitos. Usa una más larga con mayúsculas, minúsculas, números y símbolos.');
      } else {
        setFormError('No pudimos actualizar la contraseña. El enlace pudo haber vencido; solicita uno nuevo.');
      }
    } finally {
      setSaving(false);
    }
  };

  const goLogin = () => router.replace('/login');
  const requestAgain = () => router.replace({ pathname: '/login', params: { recuperar: '1' } });

  return <AppScreen title="Recuperar contraseña" subtitle="EcoPillco · Pillco Marca" back={false}>
    <Card style={styles.card}>
      {status === 'checking' ? <View style={styles.center}>
        <ActivityIndicator color={UI.primary} />
        <Text type="small" themeColor="textSecondary">Validando el enlace de recuperación…</Text>
      </View> : null}

      {status === 'ready' && !done ? <>
        <View style={{ gap: 5 }}>
          <Badge tone="green" dot>Enlace verificado</Badge>
          <Text type="title">Crea tu nueva contraseña</Text>
          <Text type="small" themeColor="textSecondary">
            Escribe y confirma tu nueva contraseña. Usa al menos 8 caracteres.
          </Text>
        </View>
        <Field label="Nueva contraseña" icon="🔒" placeholder="Nueva contraseña" value={password}
          onChangeText={setPassword} secureTextEntry={!visible} autoComplete="new-password"
          editable={!saving} maxLength={128}
          right={<Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            hitSlop={8} onPress={() => setVisible((value) => !value)} style={styles.eye}>
            <Text style={styles.eyeText}>{visible ? '🙈' : '👁️'}</Text></Pressable>} />
        <Field label="Confirmar contraseña" icon="🔒" placeholder="Repite la contraseña" value={confirm}
          onChangeText={setConfirm} secureTextEntry={!visible} autoComplete="new-password"
          editable={!saving} maxLength={128} returnKeyType="done" onSubmitEditing={() => void save()} />
        {formError ? <Notice error>{formError}</Notice> : null}
        <AppButton title={saving ? 'Guardando…' : 'Guardar nueva contraseña'} icon="✅" loading={saving}
          disabled={saving || !password || !confirm} onPress={() => void save()} />
        <AppButton title="Volver al inicio de sesión" variant="outline" disabled={saving} onPress={goLogin} />
      </> : null}

      {done ? <>
        <Badge tone="green" dot>Contraseña actualizada</Badge>
        <Text type="title">Listo</Text>
        <Notice success>Tu contraseña se actualizó correctamente. Ya puedes iniciar sesión con la nueva contraseña.</Notice>
        <AppButton title="Ir a iniciar sesión" icon="➡️" onPress={goLogin} />
      </> : null}

      {status === 'error' || status === 'missing' ? <>
        <Badge tone="amber" dot>Enlace no válido</Badge>
        <Text type="title">{status === 'error' ? 'No pudimos validar el enlace' : 'Abre el enlace de tu correo'}</Text>
        <Notice error={status === 'error'}>
          {status === 'error'
            ? `${linkError || 'El enlace no es válido o ya venció.'} Solicita uno nuevo para continuar.`
            : 'Para cambiar tu contraseña debes abrir el enlace que enviamos a tu correo. Si no lo encuentras, solicita uno nuevo.'}
        </Notice>
        <AppButton title="Solicitar nuevo enlace" icon="📧" onPress={requestAgain} />
        <AppButton title="Volver al inicio de sesión" variant="outline" onPress={goLogin} />
      </> : null}
    </Card>
  </AppScreen>;
}

const styles = StyleSheet.create({
  card: { gap: 14, maxWidth: 520, width: '100%', alignSelf: 'center' },
  center: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  eye: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  eyeText: { fontSize: 17, lineHeight: 22 },
});
