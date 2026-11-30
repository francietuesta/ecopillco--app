/**
 * Utilidades del registro ciudadano: DNI, fecha de nacimiento y celular.
 * El formulario público captura estos datos y los envía como metadatos de
 * Supabase Auth; el trigger de alta los copia a public.usuarios.
 */

/** Deja solo dígitos y recorta al largo máximo. */
export function digitsOnly(value: string, maxLength: number): string {
  return value.replace(/\D/g, '').slice(0, maxLength);
}

/** Máscara progresiva DD/MM/AAAA para el campo de fecha de nacimiento. */
export function maskBirthDate(value: string): string {
  const digits = digitsOnly(value, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Convierte DD/MM/AAAA a la fecha ISO (AAAA-MM-DD) que guarda Supabase.
 * Devuelve null si la fecha no existe, es futura o es anterior a 1900.
 */
export function parseBirthDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  if (year < 1900) return null;
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  if (date.getTime() > todayUtc) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/** Presenta una fecha ISO (AAAA-MM-DD) como DD/MM/AAAA. */
export function formatBirthDate(value?: string | null): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

/** Presenta un celular peruano de 9 dígitos como 987 654 321. */
export function formatPhone(value?: string | null): string {
  const digits = digitsOnly(value || '', 12);
  if (digits.length !== 9) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}
