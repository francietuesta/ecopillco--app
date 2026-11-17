import { createContext, type PropsWithChildren, useContext, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

export type Role = 'ciudadano' | 'conductor' | 'administrativo';
type Profile = { role: Role; name: string };
const SessionContext = createContext<{
  profile: Profile | null; ready: boolean;
  signIn: (email: string, password: string, selectedRole: Role) => Promise<void>;
  signOut: () => Promise<void>;
} | null>(null);

function normalizeRole(value: string): Role | null {
  if (value === 'ciudadano') return 'ciudadano';
  if (value === 'conductor' || value === 'recolector') return 'conductor';
  if (['admin', 'administrador', 'administrativo'].includes(value)) return 'administrativo';
  return null;
}

async function loadProfile(id: string): Promise<Profile> {
  const { data, error } = await supabase.from('usuarios').select('rol, nombre').eq('id', id).single();
  if (error || !data) throw new Error('No pudimos consultar tu perfil. Verifica que tu cuenta tenga un registro en usuarios vinculado a tu ID de autenticación.');
  const role = normalizeRole(data.rol);
  if (!role) throw new Error('Tu cuenta no tiene un rol habilitado. Contacta a la municipalidad.');
  return { role, name: data.nombre || 'Vecino' };
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && active) setProfile(null);
    });
    void supabase.auth.getSession().then(async ({ data, error }) => {
      if (error) throw error;
      if (data.session) {
        const next = await loadProfile(data.session.user.id);
        if (active) setProfile(next);
      }
    }).catch(() => { if (active) setProfile(null); }).finally(() => { if (active) setReady(true); });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const signIn = async (email: string, password: string, selectedRole: Role) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) throw new Error('No pudimos iniciar sesión. Revisa tu correo y contraseña e inténtalo de nuevo.');
    try {
      const next = await loadProfile(data.user.id);
      if (next.role !== selectedRole) throw new Error('El perfil seleccionado no coincide con tu cuenta. Selecciona tu rol asignado para continuar.');
      setProfile(next);
    } catch (error) {
      await supabase.auth.signOut();
      throw error;
    }
  };
  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error('No se pudo cerrar la sesión. Inténtalo otra vez.');
    setProfile(null);
  };
  return <SessionContext.Provider value={{ profile, ready, signIn, signOut }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionProvider is required');
  return value;
}
