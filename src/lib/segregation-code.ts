import type { SegregationCode } from '@/lib/segregation';

/**
 * Reglas puras de identificación de la segregación en origen.
 *
 * Se mantienen separadas del acceso a Supabase y al almacenamiento del
 * dispositivo para poder probarlas con `node --test` y reutilizarlas en la
 * tipificación y en el panel administrativo.
 */

export const SEGREGATION_CODE_PREFIX = 'ECO-SEG-';
/** Identificador aceptado: DNI de 8 dígitos o el código antiguo ECO-SEG-0000. */
export const SEGREGATION_CODE_PATTERN = /^(?:\d{8}|ECO-SEG-\d{4})$/;
export const DNI_PATTERN = /^\d{8}$/;

/** Normaliza un DNI escrito o leído de un QR (`04054948`, `4054948`, `04054948|...`). */
export function normalizeDni(value: string): string {
  const text = value.trim().replace(/[.\s-]/g, '');
  const digits = /^(\d{7,8})$/.exec(text);
  if (digits) return digits[1].padStart(8, '0');
  const embedded = /(?:^|\D)(\d{8})(?!\d)/.exec(value);
  return embedded ? embedded[1] : '';
}

export function isValidDni(value: string): boolean {
  return DNI_PATTERN.test(normalizeDni(value));
}

/**
 * Acepta el DNI escrito o el contenido del QR del DNI (por ejemplo
 * `22642141|DIAZ LOZANO|CARMEN|...`). También conserva los códigos antiguos
 * `ECO-SEG-0001` y los cuatro dígitos usados antes.
 */
export function normalizeSegregationCode(value: string): string {
  const text = value.trim();
  if (!text) return '';
  const legacy = /ECO[\s_-]*SEG[\s_-]*(\d{4})(?!\d)/i.exec(text);
  if (legacy) return `${SEGREGATION_CODE_PREFIX}${legacy[1]}`;
  const whole = /^\d+$/.exec(text);
  if (whole) {
    const digits = whole[0];
    if (digits.length === 8) return digits;
    if (digits.length === 7) return digits.padStart(8, '0');
    if (digits.length <= 4) return `${SEGREGATION_CODE_PREFIX}${digits.padStart(4, '0')}`;
    return digits.padStart(8, '0');
  }
  const embedded = /(?:^|\D)(\d{8})(?!\d)/.exec(text);
  if (embedded) return embedded[1];
  return text.toUpperCase();
}

export function isValidSegregationCodeFormat(code: string): boolean {
  return SEGREGATION_CODE_PATTERN.test(normalizeSegregationCode(code));
}

function entryKeys(entry: SegregationCode): string[] {
  const keys = [entry.codigo];
  if (entry.dni && entry.dni !== entry.codigo) keys.push(entry.dni);
  return keys;
}

export function findSegregationCode(code: string, catalog: SegregationCode[]): SegregationCode | null {
  const normalized = normalizeSegregationCode(code);
  const dni = normalizeDni(normalized);
  return catalog.find((item) => {
    if (!item.activo) return false;
    return entryKeys(item).includes(normalized) || (!!dni && item.dni === dni);
  }) ?? null;
}

/**
 * Un vecino puede validarse en campo si tiene DNI o si conserva un código
 * antiguo reconocible. Las filas del padrón sin DNI quedan solo para el panel
 * administrativo hasta que se completen.
 */
export function isScannableSegregationEntry(entry: SegregationCode): boolean {
  return !!entry.dni || isValidSegregationCodeFormat(entry.codigo);
}
