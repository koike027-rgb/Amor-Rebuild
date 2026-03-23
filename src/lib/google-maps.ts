import { InspectionProperty } from './types';

/**
 * Geocode a single address using Google Maps Geocoding API (server-side).
 */
export async function geocodeAddress(
  address: string,
  apiKey: string
): Promise<{ lat: number; lng: number } | null> {
  const encodedAddress = encodeURIComponent(address);
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodedAddress}&language=ja&region=JP&key=${apiKey}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Geocoding API request failed: ${response.status}`);
    }

    const data = await response.json();

    if (data.status === 'OK' && data.results.length > 0) {
      const location = data.results[0].geometry.location;
      return { lat: location.lat, lng: location.lng };
    }

    if (data.status === 'ZERO_RESULTS') {
      console.warn(`住所が見つかりません: ${address}`);
      return null;
    }

    if (data.status === 'REQUEST_DENIED') {
      throw new Error('Geocoding APIへのアクセスが拒否されました。APIキーを確認してください。');
    }

    console.warn(`Geocoding status: ${data.status} for address: ${address}`);
    return null;
  } catch (error) {
    console.error(`Geocoding error for address "${address}":`, error);
    throw error;
  }
}

/**
 * Geocode multiple properties.
 */
export async function geocodeProperties(
  properties: InspectionProperty[],
  apiKey: string
): Promise<{ properties: InspectionProperty[]; errors: string[] }> {
  const errors: string[] = [];
  const geocoded: InspectionProperty[] = [];

  // Process in batches to avoid rate limits
  const batchSize = 5;
  for (let i = 0; i < properties.length; i += batchSize) {
    const batch = properties.slice(i, i + batchSize);
    const promises = batch.map(async (property) => {
      if (property.lat && property.lng) {
        // Already geocoded
        return property;
      }

      if (!property.address) {
        errors.push(`${property.propertyName}: 住所が設定されていません`);
        return property;
      }

      try {
        const coords = await geocodeAddress(property.address, apiKey);
        if (coords) {
          return { ...property, lat: coords.lat, lng: coords.lng };
        } else {
          errors.push(`${property.propertyName}: 住所「${property.address}」のジオコーディングに失敗しました`);
          return property;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : '不明なエラー';
        errors.push(`${property.propertyName}: ${message}`);
        return property;
      }
    });

    const results = await Promise.all(promises);
    geocoded.push(...results);

    // Small delay between batches to respect rate limits
    if (i + batchSize < properties.length) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  return { properties: geocoded, errors };
}

/**
 * Calculate the straight-line distance between two coordinates (Haversine formula).
 * Returns distance in kilometers.
 */
export function calculateDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Estimate travel time in minutes based on distance.
 * Uses an average speed estimate (30 km/h for urban areas in Japan).
 */
export function estimateTravelTime(distanceKm: number): number {
  const averageSpeedKmH = 30;
  const timeHours = distanceKm / averageSpeedKmH;
  return Math.ceil(timeHours * 60);
}

/**
 * Add minutes to a time string (HH:MM format).
 * Returns the new time string.
 */
export function addMinutesToTime(time: string, minutes: number): string {
  const [hours, mins] = time.split(':').map(Number);
  const totalMinutes = hours * 60 + mins + minutes;
  const newHours = Math.floor(totalMinutes / 60) % 24;
  const newMins = totalMinutes % 60;
  return `${String(newHours).padStart(2, '0')}:${String(newMins).padStart(2, '0')}`;
}

/**
 * Format minutes into a human-readable string in Japanese.
 */
export function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes}分`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (mins === 0) {
    return `${hours}時間`;
  }
  return `${hours}時間${mins}分`;
}

/**
 * Format distance in kilometers.
 */
export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)}m`;
  }
  return `${km.toFixed(1)}km`;
}

/**
 * Fetch a travel time matrix (in minutes) using Google Maps Distance Matrix API.
 * origins[i] → destinations[j] の移動時間を matrix[i][j] として返す。
 * API エラー時は null を返し、呼び出し側でフォールバックする。
 */
export async function getDistanceMatrix(
  origins: { lat: number; lng: number }[],
  destinations: { lat: number; lng: number }[],
  apiKey: string
): Promise<number[][] | null> {
  if (origins.length === 0 || destinations.length === 0) return null;

  // Distance Matrix API は最大 25 origins × 25 destinations
  if (origins.length > 25 || destinations.length > 25) {
    console.warn('Distance Matrix: ウェイポイント数が上限(25)を超えているためスキップします');
    return null;
  }

  const originsParam = origins.map((o) => `${o.lat},${o.lng}`).join('|');
  const destinationsParam = destinations.map((d) => `${d.lat},${d.lng}`).join('|');
  const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(originsParam)}&destinations=${encodeURIComponent(destinationsParam)}&mode=driving&language=ja&key=${apiKey}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`Distance Matrix API リクエスト失敗: ${response.status}`);
      return null;
    }

    const data = await response.json();

    if (data.status !== 'OK') {
      console.warn(`Distance Matrix API ステータス: ${data.status}`);
      return null;
    }

    const matrix: number[][] = data.rows.map((row: { elements: { status: string; duration: { value: number } }[] }) =>
      row.elements.map((el) => {
        if (el.status === 'OK') {
          // duration.value は秒単位なので分に変換（切り上げ）
          return Math.ceil(el.duration.value / 60);
        }
        return -1; // 取得不可
      })
    );

    return matrix;
  } catch (error) {
    console.warn('Distance Matrix API エラー:', error);
    return null;
  }
}
