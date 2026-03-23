import { InspectionProperty, RouteResult, RouteSegment, StartLocation } from './types';
import { calculateDistance, estimateTravelTime, addMinutesToTime } from './google-maps';

interface OptimizableLocation {
  id: string;
  lat: number;
  lng: number;
}

/**
 * Nearest neighbor algorithm for route optimization.
 * Starting from a given location, always picks the nearest unvisited property.
 */
function nearestNeighborTSP(
  start: OptimizableLocation,
  properties: InspectionProperty[]
): InspectionProperty[] {
  const unvisited = [...properties];
  const ordered: InspectionProperty[] = [];
  let current: OptimizableLocation = start;

  while (unvisited.length > 0) {
    let nearestIndex = -1;
    let nearestDistance = Infinity;

    for (let i = 0; i < unvisited.length; i++) {
      const prop = unvisited[i];
      if (prop.lat === undefined || prop.lng === undefined) {
        // If no coordinates, add to end
        continue;
      }

      const distance = calculateDistance(current.lat, current.lng, prop.lat, prop.lng);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = i;
      }
    }

    if (nearestIndex === -1) {
      // No more geocoded properties, add remaining without coords
      ordered.push(...unvisited.splice(0));
      break;
    }

    const nearest = unvisited.splice(nearestIndex, 1)[0];
    ordered.push(nearest);
    if (nearest.lat !== undefined && nearest.lng !== undefined) {
      current = { id: nearest.id, lat: nearest.lat, lng: nearest.lng };
    }
  }

  return ordered;
}

/**
 * 2-opt improvement algorithm to refine the route.
 * Attempts to improve the route by reversing segments.
 */
function twoOptImprovement(
  properties: InspectionProperty[],
  start: OptimizableLocation
): InspectionProperty[] {
  if (properties.length <= 3) {
    return properties;
  }

  let improved = true;
  let route = [...properties];

  const getLocation = (index: number): OptimizableLocation | null => {
    if (index === -1) return start;
    const p = route[index];
    if (p.lat === undefined || p.lng === undefined) return null;
    return { id: p.id, lat: p.lat, lng: p.lng };
  };

  const routeDistance = (): number => {
    let total = 0;
    const startLoc = getLocation(-1);
    if (!startLoc) return Infinity;

    let prev: OptimizableLocation = startLoc;
    for (let i = 0; i < route.length; i++) {
      const curr = getLocation(i);
      if (!curr) continue;
      total += calculateDistance(prev.lat, prev.lng, curr.lat, curr.lng);
      prev = curr;
    }
    return total;
  };

  while (improved) {
    improved = false;
    const initialDistance = routeDistance();

    for (let i = 0; i < route.length - 1; i++) {
      for (let j = i + 1; j < route.length; j++) {
        // Try reversing the segment between i and j
        const newRoute = [...route];
        const segment = newRoute.slice(i, j + 1).reverse();
        newRoute.splice(i, j - i + 1, ...segment);

        const oldRoute = route;
        route = newRoute;
        const newDistance = routeDistance();

        if (newDistance < initialDistance - 0.001) {
          improved = true;
          break;
        } else {
          route = oldRoute;
        }
      }
      if (improved) break;
    }
  }

  return route;
}

/**
 * Optimize inspection route using nearest neighbor + 2-opt improvement.
 * distanceMatrix: オプション。インデックス[i][j]は出発地→物件の移動時間(分)。
 *   index 0 = startLocation, index 1..n = includedProperties の元の順序
 */
export function optimizeRoute(
  properties: InspectionProperty[],
  startLocation: StartLocation,
  startTime: string,
  distanceMatrix?: number[][]
): RouteResult {
  // Filter to only included and geocoded properties
  const includedProperties = properties.filter(
    (p) => p.included !== false && p.lat !== undefined && p.lng !== undefined
  );

  // Properties without coordinates (cannot be optimized, append at end)
  const ungeocoded = properties.filter(
    (p) => p.included !== false && (p.lat === undefined || p.lng === undefined)
  );

  if (includedProperties.length === 0 && ungeocoded.length === 0) {
    return {
      properties: [],
      totalDistance: 0,
      totalTime: 0,
      startTime,
      endTime: startTime,
      segments: [],
    };
  }

  // Run nearest neighbor algorithm
  let orderedProperties = nearestNeighborTSP(startLocation, includedProperties);

  // Apply 2-opt improvement for better results
  orderedProperties = twoOptImprovement(orderedProperties, startLocation);

  // Append ungeocoded properties at the end
  orderedProperties.push(...ungeocoded);

  // Build ID → matrix index map (index 0 = start, 1..n = includedProperties original order)
  const idToMatrixIndex = new Map<string, number>();
  if (distanceMatrix) {
    idToMatrixIndex.set(startLocation.id, 0);
    includedProperties.forEach((p, i) => idToMatrixIndex.set(p.id, i + 1));
  }

  const getMatrixTravelTime = (fromId: string, toId: string): number | null => {
    if (!distanceMatrix) return null;
    const fromIdx = idToMatrixIndex.get(fromId);
    const toIdx = idToMatrixIndex.get(toId);
    if (fromIdx === undefined || toIdx === undefined) return null;
    const minutes = distanceMatrix[fromIdx][toIdx];
    return minutes >= 0 ? minutes : null;
  };

  // Build segments and calculate times
  const segments: RouteSegment[] = [];
  let currentTime = startTime;
  let totalDistance = 0;
  let totalTime = 0;

  let prevLat = startLocation.lat;
  let prevLng = startLocation.lng;
  let prevId = startLocation.id;
  let prevName = startLocation.name;

  const orderedWithTimes: InspectionProperty[] = orderedProperties.map((property, index) => {
    let travelDistance = 0;
    let travelTime = 0;

    if (property.lat !== undefined && property.lng !== undefined) {
      travelDistance = calculateDistance(prevLat, prevLng, property.lat, property.lng);
      // Distance Matrix が利用可能な場合は実際の移動時間を使用
      const matrixTime = getMatrixTravelTime(prevId, property.id);
      travelTime = matrixTime !== null ? matrixTime : estimateTravelTime(travelDistance);
    } else {
      // Estimate 30 minutes travel for ungeocoded properties
      travelTime = 30;
      travelDistance = 0;
    }

    // Arrival time
    const arrivalTime = addMinutesToTime(currentTime, travelTime);

    // Departure time (after inspection)
    const departureTime = addMinutesToTime(arrivalTime, property.inspectionDuration);

    // Update segment
    const fromProp: InspectionProperty | StartLocation =
      index === 0
        ? { id: prevId, name: prevName, lat: prevLat, lng: prevLng }
        : orderedProperties[index - 1];

    segments.push({
      from: fromProp,
      to: property,
      distance: parseFloat(travelDistance.toFixed(2)),
      travelTime,
    });

    totalDistance += travelDistance;
    totalTime += travelTime + property.inspectionDuration;
    currentTime = departureTime;

    if (property.lat !== undefined && property.lng !== undefined) {
      prevLat = property.lat;
      prevLng = property.lng;
    }
    prevId = property.id;
    prevName = property.propertyName;

    return {
      ...property,
      order: index + 1,
      arrivalTime,
      departureTime,
    };
  });

  return {
    properties: orderedWithTimes,
    totalDistance: parseFloat(totalDistance.toFixed(2)),
    totalTime,
    startTime,
    endTime: currentTime,
    segments,
  };
}

/**
 * Validate that a route fits within working hours.
 */
export function validateWorkingHours(
  route: RouteResult,
  workStart = '08:00',
  workEnd = '18:00'
): { valid: boolean; warnings: string[] } {
  const warnings: string[] = [];

  const timeToMinutes = (time: string): number => {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
  };

  const workStartMin = timeToMinutes(workStart);
  const workEndMin = timeToMinutes(workEnd);

  for (const property of route.properties) {
    if (property.arrivalTime) {
      const arrivalMin = timeToMinutes(property.arrivalTime);
      if (arrivalMin < workStartMin) {
        warnings.push(
          `${property.propertyName}: 到着時刻(${property.arrivalTime})が業務開始時刻(${workStart})より前です`
        );
      }
      if (arrivalMin > workEndMin) {
        warnings.push(
          `${property.propertyName}: 到着時刻(${property.arrivalTime})が業務終了時刻(${workEnd})を超えています`
        );
      }
    }

    if (property.departureTime) {
      const departureMin = timeToMinutes(property.departureTime);
      if (departureMin > workEndMin + 60) {
        // Allow 1 hour grace
        warnings.push(
          `${property.propertyName}: 出発時刻(${property.departureTime})が業務終了時刻(${workEnd})を大幅に超えています`
        );
      }
    }
  }

  const endMin = timeToMinutes(route.endTime);
  if (endMin > workEndMin + 60) {
    warnings.push(
      `ルート終了時刻(${route.endTime})が業務終了時刻(${workEnd})を大幅に超えています`
    );
  }

  return { valid: warnings.length === 0, warnings };
}
