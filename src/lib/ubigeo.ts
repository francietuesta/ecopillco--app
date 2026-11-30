import peruUbigeo from '@/constants/peru-ubigeo.json';

/**
 * Departamentos, provincias y distritos del Perú usados en el registro
 * ciudadano. El archivo JSON solo guarda nombres (sin códigos de ubigeo) para
 * que las listas sean dependientes y fáciles de recorrer en el celular.
 *
 * Fuente: ubigeo INEI/RENIEC publicado por el paquete `peru-ubigeo` (0.1.3).
 * Los distritos de Pillcomarca y Huánuco se normalizaron a la grafía que usa
 * la municipalidad en la app.
 */

export type UbigeoProvince = { name: string; districts: string[] };
export type UbigeoDepartment = { name: string; provinces: UbigeoProvince[] };

export const PERU_UBIGEO = peruUbigeo as UbigeoDepartment[];

/** Ubicación inicial: la municipalidad de Pillcomarca. */
export const DEFAULT_LOCATION = {
  departamento: 'Huánuco',
  provincia: 'Huánuco',
  distrito: 'Pillcomarca',
} as const;

export function departmentOptions(): string[] {
  return PERU_UBIGEO.map((department) => department.name);
}

export function provinceOptions(departmentName: string): string[] {
  const department = PERU_UBIGEO.find((item) => item.name === departmentName);
  return department ? department.provinces.map((province) => province.name) : [];
}

export function districtOptions(departmentName: string, provinceName: string): string[] {
  const department = PERU_UBIGEO.find((item) => item.name === departmentName);
  const province = department?.provinces.find((item) => item.name === provinceName);
  return province ? province.districts : [];
}
