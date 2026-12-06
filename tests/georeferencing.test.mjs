import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PILLCO, DEMO_ROUTES, DEMO_POINTS, assignedDemoRoute, initialFleet, advanceFleet,
  vehiclePosition, vehicleOutside, isInsideGeofence, positionAlongRoute, routeLength,
  distanceMeters, stopArrival, isCoordinate, SIMULATION_TIME_SCALE, TRUCK_SPEED_MPS,
  routeOffset, arrivalTo, nearestRouteForCoordinate,
} from '../src/lib/georeferencing.ts';

test('six numbered routes with distinct trucks, colors, geofences and typed service points near Pillcomarca', () => {
  assert.deepEqual(PILLCO, { latitude: -9.9615, longitude: -76.2442 });
  assert.equal(DEMO_ROUTES.length, 6);
  assert.deepEqual(DEMO_ROUTES.map((r) => r.name), ['RUTA I', 'RUTA II', 'RUTA III', 'RUTA IV', 'RUTA V', 'RUTA VI']);
  assert.equal(new Set(DEMO_ROUTES.map((r) => r.truck)).size, 6);
  assert.equal(new Set(DEMO_ROUTES.map((r) => r.color)).size, 6);
  for (const route of DEMO_ROUTES) {
    assert.doesNotMatch(route.id + ' ' + route.name, /verde|azul|violeta|roja|amarilla|naranja/i);
    assert.ok(routeLength(route.points) > 600);
    // Los recorridos reales bordean las calles del distrito y superan los 5 km.
    assert.ok(routeLength(route.points) < 15000);
    for (let meters = 0; meters <= routeLength(route.points); meters += 10) {
      const position = positionAlongRoute(route.points, meters);
      assert.ok(isInsideGeofence(position, route.geofence), route.name + ' remains within assigned zone');
      assert.ok(distanceMeters(PILLCO, position) < 4500);
    }
  }
  assert.ok(DEMO_POINTS.some((p) => p.kind === 'critical'));
  assert.ok(DEMO_POINTS.some((p) => p.kind === 'recycling'));
});

test('point-in-polygon supports boundaries, concave polygons and invalid coordinates', () => {
  const polygon = [
    { latitude: 0, longitude: 0 }, { latitude: 0, longitude: 4 },
    { latitude: 2, longitude: 2 }, { latitude: 4, longitude: 4 }, { latitude: 4, longitude: 0 },
  ];
  assert.equal(isInsideGeofence({ latitude: 1, longitude: 1 }, polygon), true);
  assert.equal(isInsideGeofence({ latitude: 2, longitude: 3 }, polygon), false);
  assert.equal(isInsideGeofence({ latitude: 0, longitude: 2 }, polygon), true);
  assert.equal(isInsideGeofence(polygon[0], polygon), true);
  assert.equal(isInsideGeofence(PILLCO, []), false);
  assert.equal(isInsideGeofence({ latitude: NaN, longitude: 0 }, polygon), false);
  assert.equal(isCoordinate({ latitude: 92, longitude: 0 }), false);
});

test('interpolation moves proportionally, clamps endpoints and handles repeated vertices', () => {
  const a = PILLCO, b = { latitude: a.latitude + 0.001, longitude: a.longitude };
  const length = distanceMeters(a, b);
  const halfway = positionAlongRoute([a, a, b], length / 2);
  assert.ok(Math.abs(distanceMeters(a, halfway) - length / 2) < 0.01);
  assert.deepEqual(positionAlongRoute([a, b], -50), a);
  assert.deepEqual(positionAlongRoute([a, b], length * 5), b);
  assert.deepEqual(positionAlongRoute([], 10), PILLCO);
});

test('driver test assignment is stable and starts stopped; monitors start with active trucks', () => {
  const assigned = assignedDemoRoute('a-user-id');
  assert.equal(assignedDemoRoute('a-user-id').id, assigned.id);
  const driverFleet = initialFleet(assigned.id);
  assert.equal(driverFleet.find((v) => v.routeId === assigned.id).status, 'pendiente');
  assert.equal(initialFleet().filter((v) => v.status === 'en_curso').length, 6);
  assert.deepEqual(advanceFleet(driverFleet, -1), driverFleet);
  assert.deepEqual(advanceFleet(driverFleet, NaN), driverFleet);
});

test('simulation advances every route at configured speed, without changing pending vehicles', () => {
  const fleet = initialFleet(DEMO_ROUTES[0].id);
  const next = advanceFleet(fleet, 1);
  assert.equal(next[0].meters, 0);
  assert.ok(Math.abs(next[1].meters - fleet[1].meters - SIMULATION_TIME_SCALE * TRUCK_SPEED_MPS) < 1e-8);
  assert.ok(distanceMeters(vehiclePosition(next[1]), vehiclePosition(fleet[1])) > 20);
  assert.equal(vehicleOutside(next[1]), false);
});

test('simulated deviation exits the polygon and returning clears the geofence alert', () => {
  for (const v of initialFleet()) {
    const deviating = { ...v, deviating: true };
    assert.equal(vehicleOutside(deviating), true);
    assert.equal(isInsideGeofence(vehiclePosition(deviating), DEMO_ROUTES.find((r) => r.id === v.routeId).geofence), false);
    assert.equal(vehicleOutside({ ...deviating, deviating: false }), false);
  }
});

test('completed vehicles stop, stay at route end, and clear any deviation', () => {
  const completed = advanceFleet(initialFleet().map((v) => ({ ...v, deviating: true })), 10000);
  assert.ok(completed.every((v) => v.status === 'completada' && !vehicleOutside(v)));
  assert.deepEqual(advanceFleet(completed, 30), completed);
  for (const v of completed) {
    const route = DEMO_ROUTES.find((r) => r.id === v.routeId);
    assert.deepEqual(vehiclePosition(v), route.points.at(-1));
  }
});

test('arrival estimates decrease toward reference stop and indicate a truck already passed', () => {
  const truck = initialFleet()[0];
  const start = stopArrival(truck);
  const approaching = stopArrival({ ...truck, meters: 200 });
  assert.equal(start.passed, false);
  assert.ok(approaching.meters < start.meters);
  assert.ok(approaching.minutes <= start.minutes);
  assert.equal(stopArrival({ ...truck, meters: routeLength(DEMO_ROUTES[0].points) }).passed, true);
});

test('a house is assigned to the segregation route whose line passes closest to it', () => {
  // Varias rutas comparten avenidas troncales, así que el criterio es que la
  // ruta devuelta pase realmente sobre el punto (distancia mínima), no que sea
  // forzosamente la misma ruta del catálogo.
  for (const route of DEMO_ROUTES) {
    const mid = route.points[Math.floor(route.points.length / 2)];
    const nearest = nearestRouteForCoordinate(mid);
    const nearestRoute = DEMO_ROUTES.find((item) => item.id === nearest.id);
    assert.ok(routeOffset(nearestRoute.points, mid).distance < 3);

    const nearHouse = { latitude: mid.latitude + 0.0002, longitude: mid.longitude };
    const nearestHouse = DEMO_ROUTES.find((item) => item.id === nearestRouteForCoordinate(nearHouse).id);
    assert.ok(routeOffset(nearestHouse.points, nearHouse).distance < 30);
  }
  assert.equal(nearestRouteForCoordinate({ latitude: NaN, longitude: NaN }).id, DEMO_ROUTES[0].id);
});

test('pickup arrival follows the closest route point to the citizen address', () => {
  const route = DEMO_ROUTES[0];
  const total = routeLength(route.points);
  const pickup = route.referenceStop;
  const offset = routeOffset(route.points, pickup);
  assert.ok(offset.distance < 5);
  assert.ok(offset.meters > 0 && offset.meters < total);

  const truck = { routeId: route.id, meters: 0, status: 'en_curso', deviating: false };
  const start = arrivalTo(truck, pickup);
  const approaching = arrivalTo({ ...truck, meters: offset.meters / 2 }, pickup);
  assert.equal(start.passed, false);
  assert.ok(approaching.meters < start.meters);
  assert.ok(approaching.minutes <= start.minutes);
  assert.equal(arrivalTo({ ...truck, meters: total }, pickup).passed, true);
  assert.ok(arrivalTo(truck, { latitude: NaN, longitude: 0 }).distance >= 0);
});
