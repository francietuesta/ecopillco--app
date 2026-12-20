export type PanelRole = 'ciudadano' | 'conductor' | 'cuadrilla' | 'administrativo' | 'supervisor';

export type Permission =
  | 'monitoreo'
  | 'programacion'
  | 'reportes'
  | 'usuarios'
  | 'campanas'
  | 'novedades'
  | 'tutoriales'
  | 'segregacion'
  | 'equipo'
  | 'exportaciones'
  | 'avisos'
  | 'puntos';

export const ALL_PERMISSIONS: Permission[] = [
  'monitoreo', 'programacion', 'reportes', 'usuarios', 'campanas',
  'novedades', 'tutoriales', 'segregacion', 'equipo', 'exportaciones', 'avisos', 'puntos',
];

export const PERMISSION_META: { id: Permission; label: string; detail: string }[] = [
  { id: 'monitoreo', label: 'Monitoreo', detail: 'Mapa en vivo y alertas de geocerca.' },
  { id: 'programacion', label: 'Programación', detail: 'Rutas, cuadrillas, horarios y geocercas.' },
  { id: 'reportes', label: 'Reportes', detail: 'Alertas ciudadanas, incidencias y despacho.' },
  { id: 'usuarios', label: 'Usuarios', detail: 'Crear cuentas, roles y permisos.' },
  { id: 'campanas', label: 'Campañas', detail: 'Campañas de beneficios y pop-ups informativos.' },
  { id: 'novedades', label: 'Novedades', detail: 'Noticias, campañas y avisos para los ciudadanos.' },
  { id: 'tutoriales', label: 'Tutoriales', detail: 'Tutoriales de convivencia para la app del ciudadano.' },
  { id: 'segregacion', label: 'Segregación', detail: 'Padrón de vecinos identificados por DNI.' },
  { id: 'equipo', label: 'Equipo', detail: 'Titulares, auxiliares y vehículos.' },
  { id: 'exportaciones', label: 'Exportaciones', detail: 'Descargar la información en Excel.' },
  { id: 'avisos', label: 'Avisos', detail: 'Enviar avisos de recolección.' },
  { id: 'puntos', label: 'Puntos', detail: 'Puntos de reciclaje y acopio.' },
];

export function permissionsForRole(role: PanelRole | string): Permission[] {
  if (role === 'administrativo') return [...ALL_PERMISSIONS];
  if (role === 'supervisor') {
    return ['monitoreo', 'programacion', 'reportes', 'equipo', 'exportaciones', 'avisos', 'puntos'];
  }
  if (role === 'conductor' || role === 'cuadrilla') return [];
  return [];
}

/** Limpia una lista remota y, si viene vacía, aplica el permiso del rol. */
export function normalizePermissions(value: unknown, role: PanelRole | string): Permission[] {
  // `undefined` significa que la columna aún no existe: se usan los permisos
  // del rol. Un arreglo vacío sí significa "sin permisos".
  if (value === undefined || value === null) return permissionsForRole(role);
  const source = Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
  const valid = source.filter((item): item is Permission => ALL_PERMISSIONS.includes(item as Permission));
  return Array.from(new Set(valid));
}

export function hasPermission(
  profile: { role: PanelRole | string; permissions?: string[] } | null | undefined,
  permission: Permission,
): boolean {
  if (!profile) return false;
  if (profile.role === 'administrativo') return true;
  const permissions = profile.permissions !== undefined
    ? profile.permissions
    : permissionsForRole(profile.role);
  return permissions.includes(permission);
}

export function canOpenPanel(profile: { role: PanelRole | string } | null | undefined): boolean {
  return profile?.role === 'administrativo' || profile?.role === 'supervisor';
}

export function permissionLabel(id: string): string {
  return PERMISSION_META.find((item) => item.id === id)?.label ?? id;
}
