import type { FieldRecord } from '@/lib/field-records';
import type { Report } from '@/lib/reports';

/* ---------------------------------------------------------------------------
 * Datos de demostración del panel administrativo.
 *
 * El panel consulta Supabase primero. Si la tabla todavía no existe (por
 * ejemplo, PGRST205 porque la migración SQL no se aplicó) o la consulta falla,
 * el panel usa estas filas para que ninguna sección quede vacía. Siempre se
 * muestran con el distintivo "Datos de demostración" para no confundirlos con
 * información real del distrito.
 * ------------------------------------------------------------------------- */

export type AdminUser = {
  id: string;
  nombre: string;
  rol: string;
  activo: boolean;
  permisos: string[];
};

export const ADMIN_PERMISSIONS = [
  'ver_dashboard',
  'gestionar_usuarios',
  'validar_reportes',
  'registrar_pesajes',
  'gestionar_rutas',
];

export const DEMO_USERS: AdminUser[] = [
  { id: 'demo-user-1', nombre: 'Ana Torres', rol: 'administrativo', activo: true, permisos: ADMIN_PERMISSIONS },
  { id: 'demo-user-2', nombre: 'Luis Quispe', rol: 'conductor', activo: true, permisos: ADMIN_PERMISSIONS },
  { id: 'demo-user-3', nombre: 'María Salazar', rol: 'conductor', activo: true, permisos: ADMIN_PERMISSIONS },
  { id: 'demo-user-4', nombre: 'Jorge Ramos', rol: 'conductor', activo: true, permisos: ADMIN_PERMISSIONS },
  { id: 'demo-user-5', nombre: 'Lucía Paredes', rol: 'ciudadano', activo: true, permisos: ADMIN_PERMISSIONS },
  { id: 'demo-user-6', nombre: 'Carlos Mendoza', rol: 'conductor', activo: false, permisos: ADMIN_PERMISSIONS },
];

export const DEMO_REPORTS: Report[] = [
  {
    id: 'demo-report-1',
    descripcion: 'Acumulación de bolsas frente a la losa deportiva de Cayhuayna.',
    lat: -9.9634, lng: -76.2497,
    created_at: '2026-11-18T08:40:00-05:00',
    estado: 'pendiente', volumen: 'Mediano', tipo_desecho: 'bolsa-domiciliario',
  },
  {
    id: 'demo-report-2',
    descripcion: 'Montículo de escombros en la esquina de Av. Universitaria con Jr. Los Álamos.',
    lat: -9.9612, lng: -76.2471,
    created_at: '2026-11-18T07:55:00-05:00',
    estado: 'validado', volumen: 'Grande', tipo_desecho: 'escombros-desmonte',
  },
  {
    id: 'demo-report-3',
    descripcion: 'Residuos mezclados sin segregar en el mercado de Pillcomarca centro.',
    lat: -9.9691, lng: -76.2534,
    created_at: '2026-11-17T16:20:00-05:00',
    estado: 'en_atencion', volumen: 'Mediano', tipo_desecho: 'residuos-mixteados',
  },
  {
    id: 'demo-report-4',
    descripcion: 'Contenedor rebosado en el eje de Av. Juan Velasco Alvarado.',
    lat: -9.9658, lng: -76.2518,
    created_at: '2026-11-17T11:05:00-05:00',
    estado: 'atendido', volumen: 'Grande', tipo_desecho: 'bolsa-domiciliario',
  },
  {
    id: 'demo-report-5',
    descripcion: 'Punto crítico de quema de residuos cerca al colegio de Cayhuayna.',
    lat: -9.9602, lng: -76.2450,
    created_at: '2026-11-16T18:30:00-05:00',
    estado: 'atendido', volumen: 'Pequeño', tipo_desecho: 'montículo-grande',
  },
];

export const DEMO_FIELD_RECORDS: FieldRecord[] = [
  {
    id: 'demo-record-1', conductor_id: 'demo-user-2', conductor_nombre: 'Luis Quispe',
    ruta_id: 'ruta-1', sector: 'Calle San Andrés · Av. Juan Velasco Alvarado',
    ciudadano_nombre: 'Carmen Díaz Lozano', ciudadano_dni: '22642141', tipo_residuo: 'plastico',
    kg: 184.5, incidencia: 'normal', observacion: 'Recojo completo del turno mañana.',
    evidencia_url: null, created_at: '2026-11-18T09:10:00-05:00',
  },
  {
    id: 'demo-record-2', conductor_id: 'demo-user-2', conductor_nombre: 'Luis Quispe',
    ruta_id: 'ruta-1', sector: 'Calle San Andrés · Av. Juan Velasco Alvarado',
    ciudadano_nombre: 'Josefa Adan Majino', ciudadano_dni: '72259531', tipo_residuo: 'carton',
    kg: 96.25, incidencia: 'normal', observacion: 'Cartón compactado en el punto de acopio.',
    evidencia_url: null, created_at: '2026-11-18T09:35:00-05:00',
  },
  {
    id: 'demo-record-3', conductor_id: 'demo-user-3', conductor_nombre: 'María Salazar',
    ruta_id: 'ruta-2', sector: 'Jr. Guardia Civil · Av. Malecón Walker Soberón',
    ciudadano_nombre: 'Susy Pilar Pineda Pujay', ciudadano_dni: '22511903', tipo_residuo: 'vidrio',
    kg: 42.8, incidencia: 'obstruccion_vial', observacion: 'Camión estacionado bloqueó el pasaje por 15 minutos.',
    evidencia_url: null, created_at: '2026-11-18T10:20:00-05:00', atendido: true,
  },
  {
    id: 'demo-record-4', conductor_id: 'demo-user-3', conductor_nombre: 'María Salazar',
    ruta_id: 'ruta-2', sector: 'Jr. Guardia Civil · Av. Malecón Walker Soberón',
    ciudadano_nombre: 'Flor Divina Berrospi Copia', ciudadano_dni: '22498047', tipo_residuo: 'papel',
    kg: 58.4, incidencia: 'normal', observacion: 'Papel y periódico recogidos en el sector.',
    evidencia_url: null, created_at: '2026-11-18T10:55:00-05:00',
  },
  {
    id: 'demo-record-5', conductor_id: 'demo-user-4', conductor_nombre: 'Jorge Ramos',
    ruta_id: 'ruta-3', sector: 'Psj. Pillco Mozo · Av. Juan Velasco Alvarado',
    ciudadano_nombre: 'Yesi Cisneros Berrospi', ciudadano_dni: '45885730', tipo_residuo: 'metales',
    kg: 27.6, incidencia: 'rechazo_material', observacion: 'Material contaminado con restos orgánicos; se derivó a disposición final.',
    evidencia_url: null, created_at: '2026-11-17T15:10:00-05:00',
  },
  {
    id: 'demo-record-6', conductor_id: 'demo-user-4', conductor_nombre: 'Jorge Ramos',
    ruta_id: 'ruta-3', sector: 'Psj. Pillco Mozo · Av. Juan Velasco Alvarado',
    ciudadano_nombre: 'Ericka Elías Loreña', ciudadano_dni: '44137453', tipo_residuo: 'plastico',
    kg: 133.9, incidencia: 'normal', observacion: 'Segunda vuelta por mayor cantidad de envases.',
    evidencia_url: null, created_at: '2026-11-17T15:45:00-05:00',
  },
  {
    id: 'demo-record-7', conductor_id: 'demo-user-2', conductor_nombre: 'Luis Quispe',
    ruta_id: 'ruta-1', sector: 'Calle San Andrés · Av. Juan Velasco Alvarado',
    ciudadano_nombre: 'Ricardo Palomino del Aguila', ciudadano_dni: '40553634', tipo_residuo: 'carton',
    kg: 71.3, incidencia: 'problema_operativo', observacion: 'Balanza sin batería al inicio de la jornada.',
    evidencia_url: null, created_at: '2026-11-17T08:25:00-05:00',
  },
  {
    id: 'demo-record-8', conductor_id: 'demo-user-3', conductor_nombre: 'María Salazar',
    ruta_id: 'ruta-2', sector: 'Jr. Guardia Civil · Av. Malecón Walker Soberón',
    ciudadano_nombre: 'Nancy Martínez Castro', ciudadano_dni: '22660462', tipo_residuo: 'vidrio',
    kg: 64.7, incidencia: 'normal', observacion: 'Vidrio separado correctamente por los vecinos.',
    evidencia_url: null, created_at: '2026-11-16T11:30:00-05:00',
  },
];
