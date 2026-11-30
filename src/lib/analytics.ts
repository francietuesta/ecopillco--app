import type { FieldRecord } from '@/lib/field-records';
import type { Report } from '@/lib/reports';
import type { RouteAssignment } from '@/lib/route-assignments';

export type KpiPeriod = 7 | 30 | 90;

export type RouteEfficiency = {
  routeId: string;
  routeName: string;
  truck: string;
  kg: number;
  tons: number;
  records: number;
  activeDays: number;
  kgPerDay: number;
  tonsPerDay: number;
  kgPerKm: number | null;
  tonsPerKm: number | null;
  distanceKm: number | null;
};

export type OperationsKpis = {
  periodDays: KpiPeriod;
  totalKg: number;
  totalTons: number;
  records: number;
  activeRoutes: number;
  coveredRoutes: number;
  coveragePct: number;
  averageKgPerRoute: number;
  averageTonsPerRoute: number;
  routes: RouteEfficiency[];
  reports: number;
  attendedReports: number;
  attentionPct: number;
};

export function kgToTons(kg: number): number {
  return Math.round(((Number.isFinite(kg) ? kg : 0) / 1000) * 100) / 100;
}

export function formatTons(kg: number): string {
  return `${kgToTons(kg).toFixed(2).replace('.', ',')} t`;
}

export function formatTonsValue(tons: number): string {
  return `${(Number.isFinite(tons) ? tons : 0).toFixed(2).replace('.', ',')} t`;
}

function startOfPeriod(days: number): number {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  return start.getTime();
}

function inPeriod(value: string, start: number): boolean {
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time >= start;
}

/** Agrupa los registros de campo por ruta y calcula kg/día y kg/km. */
export function summarizeOperations(input: {
  records: FieldRecord[];
  assignments: RouteAssignment[];
  reports: Report[];
  periodDays: KpiPeriod;
}): OperationsKpis {
  const start = startOfPeriod(input.periodDays);
  const records = input.records.filter((record) => inPeriod(record.created_at, start));
  const reports = input.reports.filter((report) => inPeriod(report.created_at || '', start));
  const activeAssignments = input.assignments.filter((assignment) => assignment.active);
  const routeById = new Map(activeAssignments.map((assignment) => [assignment.routeId, assignment]));

  const byRoute = new Map<string, {
    routeId: string;
    routeName: string;
    truck: string;
    kg: number;
    records: number;
    days: Set<string>;
    distanceKm: number | null;
  }>();

  for (const record of records) {
    const assignment = routeById.get(record.ruta_id);
    const current = byRoute.get(record.ruta_id) ?? {
      routeId: record.ruta_id,
      routeName: assignment?.routeName || record.ruta_id,
      truck: assignment?.truck || 'Sin unidad',
      kg: 0,
      records: 0,
      days: new Set<string>(),
      distanceKm: assignment?.distanceMeters ? assignment.distanceMeters / 1000 : null,
    };
    current.kg += record.kg;
    current.records += 1;
    current.days.add(record.created_at.slice(0, 10));
    byRoute.set(record.ruta_id, current);
  }

  const routes: RouteEfficiency[] = Array.from(byRoute.values())
    .map((item) => {
      const kg = Math.round(item.kg * 100) / 100;
      const kgPerDay = item.days.size ? Math.round((item.kg / item.days.size) * 100) / 100 : 0;
      const kgPerKm = item.distanceKm && item.distanceKm > 0
        ? Math.round((item.kg / item.distanceKm) * 100) / 100
        : null;
      return {
        routeId: item.routeId,
        routeName: item.routeName,
        truck: item.truck,
        kg,
        tons: kgToTons(kg),
        records: item.records,
        activeDays: item.days.size,
        kgPerDay,
        tonsPerDay: kgToTons(kgPerDay),
        kgPerKm,
        tonsPerKm: kgPerKm !== null ? kgToTons(kgPerKm) : null,
        distanceKm: item.distanceKm ? Math.round(item.distanceKm * 100) / 100 : null,
      };
    })
    .sort((a, b) => b.kg - a.kg);

  const totalKg = Math.round(records.reduce((sum, record) => sum + record.kg, 0) * 100) / 100;
  const coveredRoutes = routes.length;
  const activeRoutes = activeAssignments.length;
  const attendedReports = reports.filter((report) => report.estado === 'atendido').length;

  const averageKgPerRoute = coveredRoutes ? Math.round((totalKg / coveredRoutes) * 100) / 100 : 0;
  return {
    periodDays: input.periodDays,
    totalKg,
    totalTons: kgToTons(totalKg),
    records: records.length,
    activeRoutes,
    coveredRoutes,
    coveragePct: activeRoutes ? Math.round((coveredRoutes / activeRoutes) * 100) : 0,
    averageKgPerRoute,
    averageTonsPerRoute: kgToTons(averageKgPerRoute),
    routes,
    reports: reports.length,
    attendedReports,
    attentionPct: reports.length ? Math.round((attendedReports / reports.length) * 100) : 0,
  };
}
