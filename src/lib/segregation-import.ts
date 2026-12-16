import * as XLSX from 'xlsx';

/**
 * Lector de Excel/CSV para añadir personas al padrón de segregación.
 *
 * Acepta hojas con encabezados reconocibles (DNI y Nombre obligatorios) y
 * columnas opcionales de dirección, vivienda, zona, ruta, habitantes, celular,
 * correo, residuos, participación anterior, establecimiento y coordenadas. También
 * entiende el formato del "Padrón General" con filas de sección "RUTA n".
 */

export type ImportedPerson = {
  rowNumber: number;
  /** DNI de 8 dígitos o cadena vacía si no es válido. */
  dni: string;
  /** Valor tal como viene en el archivo (para dni_declarado). */
  dniRaw: string;
  titular: string;
  direccion: string;
  codigoVivienda: string;
  zona: string;
  routeId: string;
  latitude?: number;
  longitude?: number;
  habitantes?: number;
  celular: string;
  correo: string;
  tipoResiduos: string;
  tipoEstablecimiento: string;
  participoAntes?: boolean;
  numeroPadron?: number;
};

export type ParsedSegregationImport = {
  fileName: string;
  sheetName: string;
  people: ImportedPerson[];
  skippedRows: number;
  warnings: string[];
};

type ColumnMap = {
  dni?: number;
  nombre?: number;
  direccion?: number;
  codigoVivienda?: number;
  zona?: number;
  ruta?: number;
  habitantes?: number;
  celular?: number;
  correo?: number;
  tipoResiduos?: number;
  participoAntes?: number;
  tipoEstablecimiento?: number;
  latitud?: number;
  longitud?: number;
  numero?: number;
};

type FoundColumns = ColumnMap & { nombre: number };

const ROMAN_ROUTES: Record<string, string> = {
  i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6',
};

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\u00a0/g, ' ').trim();
}

function cleanText(value: unknown): string {
  const text = cellText(value);
  return /^-+$/.test(text) ? '' : text;
}

function normalizeHeader(value: unknown): string {
  return cellText(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function parseRouteId(value: unknown): string {
  const header = normalizeHeader(value);
  if (!header) return '';
  const match = /ruta\s*(?:n\s*[°º]?\s*)?([0-9]+|i{1,3}|iv|v|vi)\b/.exec(header);
  if (!match) return '';
  const raw = match[1];
  const number = /^\d+$/.test(raw) ? raw : ROMAN_ROUTES[raw];
  return number && /^[1-6]$/.test(number) ? `ruta-${number}` : '';
}

function mapHeader(row: unknown[]): ColumnMap {
  const columns: ColumnMap = {};
  row.forEach((cell, index) => {
    const header = normalizeHeader(cell);
    if (!header) return;
    if (columns.dni == null && /\b(dni|documento)\b/.test(header)) { columns.dni = index; return; }
    if (columns.nombre == null && /(nombre|participante|representante|titular|vecino|familia)/.test(header)) { columns.nombre = index; return; }
    if (columns.direccion == null && /(direccion|sector|domicilio)/.test(header)) { columns.direccion = index; return; }
    if (columns.codigoVivienda == null && /vivienda/.test(header) && /(codigo|cod)/.test(header)) { columns.codigoVivienda = index; return; }
    if (columns.zona == null && /zona/.test(header)) { columns.zona = index; return; }
    if (columns.ruta == null && /^ruta\b/.test(header)) { columns.ruta = index; return; }
    if (columns.habitantes == null && /habitante/.test(header)) { columns.habitantes = index; return; }
    if (columns.correo == null && /(correo|e-?mail)/.test(header)) { columns.correo = index; return; }
    if (columns.celular == null && /(celular|telefono|contacto)/.test(header)) { columns.celular = index; return; }
    if (columns.tipoResiduos == null && /residuo/.test(header)) { columns.tipoResiduos = index; return; }
    if (columns.participoAntes == null && /particip/.test(header)) { columns.participoAntes = index; return; }
    if (columns.tipoEstablecimiento == null && /establecimiento/.test(header)) { columns.tipoEstablecimiento = index; return; }
    if (columns.latitud == null && /^lat/.test(header)) { columns.latitud = index; return; }
    if (columns.longitud == null && /^(lon|lng)/.test(header)) { columns.longitud = index; return; }
    if (columns.numero == null && /^(n\s*[°ºo]?|nro\.?|numero|#)$/.test(header)) { columns.numero = index; }
  });
  return columns;
}

/** Acepta DNIs numéricos o de texto (con ceros a la izquierda) de 6 a 8 dígitos. */
function normalizeImportedDni(value: unknown): string {
  const raw = cellText(value);
  if (!raw) return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    const digits = String(Math.trunc(value));
    return /^\d{6,8}$/.test(digits) ? digits.padStart(8, '0') : '';
  }
  const digits = raw.replace(/[.\s-]/g, '');
  return /^\d{6,8}$/.test(digits) ? digits.padStart(8, '0') : '';
}

function toInteger(value: unknown): number | undefined {
  const raw = cellText(value);
  if (!raw) return undefined;
  const number = Number(raw.replace(/,/g, '.'));
  return Number.isFinite(number) ? Math.trunc(number) : undefined;
}

function toCoordinateNumber(value: unknown): number | undefined {
  const raw = cellText(value);
  if (!raw) return undefined;
  const number = Number(raw.replace(',', '.'));
  return Number.isFinite(number) ? number : undefined;
}

function toBoolean(value: unknown): boolean | undefined {
  const raw = normalizeHeader(value);
  if (!raw) return undefined;
  if (raw.startsWith('s')) return true;
  if (raw.startsWith('n')) return false;
  return undefined;
}

function normalizeWaste(value: unknown): string {
  const raw = cleanText(value);
  if (!raw) return '';
  const flat = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const inorg = flat.includes('inorg');
  const rest = flat.replace(/inorg[a-z]*/g, ' ');
  const org = rest.includes('organ');
  if (inorg && org) return 'Inorgánico y Orgánico';
  if (inorg) return 'Inorgánico';
  if (org) return 'Orgánico';
  return raw;
}

function readWorkbook(data: ArrayBuffer, fileName: string): XLSX.WorkBook {
  if (/\.csv$/i.test(fileName) && typeof TextDecoder !== 'undefined') {
    let text = new TextDecoder('utf-8').decode(new Uint8Array(data));
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    return XLSX.read(text, { type: 'string' });
  }
  return XLSX.read(new Uint8Array(data), { type: 'array' });
}

export function parseSegregationWorkbook(data: ArrayBuffer, fileName: string): ParsedSegregationImport {
  const workbook = readWorkbook(data, fileName);

  let chosen: { sheetName: string; rows: unknown[][]; headerIndex: number; columns: FoundColumns } | null = null;
  let nameOnlyFallback: { sheetName: string; rows: unknown[][]; headerIndex: number; columns: FoundColumns } | null = null;
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    const limit = Math.min(rows.length, 25);
    for (let index = 0; index < limit; index += 1) {
      const columns = mapHeader(rows[index] ?? []);
      if (columns.nombre == null) continue;
      const candidate = { sheetName, rows, headerIndex: index, columns: columns as FoundColumns };
      if (columns.dni != null) { chosen = candidate; break; }
      if (!nameOnlyFallback) nameOnlyFallback = candidate;
    }
    if (chosen) break;
  }
  chosen = chosen ?? nameOnlyFallback;
  if (!chosen) {
    throw new Error('No encontré una hoja con una columna de Nombre. Usa la plantilla o un Excel con encabezados de Nombre y DNI.');
  }

  const { sheetName, rows, headerIndex, columns } = chosen;
  let currentRoute = parseRouteId(sheetName);
  for (let index = 0; index < headerIndex; index += 1) {
    const rowsLabels = (rows[index] ?? []).map((cell) => parseRouteId(cell)).filter(Boolean);
    if (rowsLabels.length) currentRoute = rowsLabels[rowsLabels.length - 1];
  }

  const people: ImportedPerson[] = [];
  const warnings: string[] = [];
  let skippedRows = 0;
  let rowsWithoutDni = 0;

  for (let index = headerIndex + 1; index < rows.length; index += 1) {
    const row = rows[index] ?? [];
    // El padrón repite el encabezado en cada sección de ruta: no es una persona.
    const repeatedHeader = mapHeader(row);
    if (repeatedHeader.dni != null && repeatedHeader.nombre != null) continue;
    const nameCell = row[columns.nombre];
    const dniCell = columns.dni != null ? row[columns.dni] : '';
    const rawName = cleanText(nameCell);
    const rawDni = cleanText(dniCell);
    const rawDirection = columns.direccion != null ? cleanText(row[columns.direccion]) : '';
    const routeLabel = row.map((cell) => parseRouteId(cell)).find(Boolean) || '';

    if (!rawName && !rawDni && !rawDirection) {
      if (routeLabel) currentRoute = routeLabel;
      else if (row.some((cell) => cleanText(cell) !== '')) skippedRows += 1;
      continue;
    }
    if (!rawName) {
      skippedRows += 1;
      continue;
    }

    const dni = normalizeImportedDni(dniCell);
    if (!dni) rowsWithoutDni += 1;
    const codigoVivienda = columns.codigoVivienda != null
      ? cleanText(row[columns.codigoVivienda]).toUpperCase().replace(/\s+/g, '')
      : '';
    const direccion = (rawDirection || (codigoVivienda ? `Vivienda ${codigoVivienda}` : 'Pillcomarca')).slice(0, 120);
    const zona = columns.zona != null ? cleanText(row[columns.zona]) : '';
    const explicitRoute = columns.ruta != null ? parseRouteId(row[columns.ruta]) : '';
    const latitude = columns.latitud != null ? toCoordinateNumber(row[columns.latitud]) : undefined;
    const longitude = columns.longitud != null ? toCoordinateNumber(row[columns.longitud]) : undefined;
    const hasCoordinate = latitude !== undefined && longitude !== undefined
      && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      && !(latitude === 0 && longitude === 0);

    const person: ImportedPerson = {
      rowNumber: index + 1,
      dni,
      dniRaw: rawDni,
      titular: rawName.slice(0, 120),
      direccion,
      codigoVivienda,
      zona,
      routeId: explicitRoute || currentRoute || '',
      ...(hasCoordinate ? { latitude, longitude } : {}),
      ...(columns.habitantes != null ? { habitantes: toInteger(row[columns.habitantes]) } : {}),
      celular: columns.celular != null ? cleanText(row[columns.celular]) : '',
      correo: columns.correo != null ? cleanText(row[columns.correo]).slice(0, 160) : '',
      tipoResiduos: columns.tipoResiduos != null ? normalizeWaste(row[columns.tipoResiduos]) : '',
      tipoEstablecimiento: columns.tipoEstablecimiento != null ? cleanText(row[columns.tipoEstablecimiento]).slice(0, 80) : '',
      ...(columns.participoAntes != null ? { participoAntes: toBoolean(row[columns.participoAntes]) } : {}),
      ...(columns.numero != null ? { numeroPadron: toInteger(row[columns.numero]) } : {}),
    };
    people.push(person);
  }

  if (rowsWithoutDni) {
    warnings.push(`${rowsWithoutDni} fila(s) sin DNI válido se importarán como «Sin DNI».`);
  }
  if (skippedRows) {
    warnings.push(`${skippedRows} fila(s) vacías o sin nombre fueron ignoradas.`);
  }

  return { fileName, sheetName, people, skippedRows, warnings };
}
