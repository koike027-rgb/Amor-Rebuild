import { NextRequest, NextResponse } from 'next/server';
import { optimizeRoute, validateWorkingHours } from '@/lib/route-optimizer';
import { getDistanceMatrix } from '@/lib/google-maps';
import { RouteOptimizeRequest } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const body: RouteOptimizeRequest = await request.json();

    if (!body.properties || !Array.isArray(body.properties)) {
      return NextResponse.json(
        { error: '物件リストが正しく指定されていません。' },
        { status: 400 }
      );
    }

    if (!body.startLocation) {
      return NextResponse.json(
        { error: '出発地点が指定されていません。' },
        { status: 400 }
      );
    }

    const startTime = body.startTime || '09:00';

    // Distance Matrix API で実際の道路移動時間を取得（失敗時はフォールバック）
    let distanceMatrix: number[][] | undefined;
    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (apiKey) {
      const geocodedProps = body.properties.filter(
        (p) => p.included !== false && p.lat !== undefined && p.lng !== undefined
      );
      // waypoints: [startLocation, ...geocodedProps]（最大25件）
      if (geocodedProps.length > 0 && geocodedProps.length <= 24) {
        const waypoints = [
          { lat: body.startLocation.lat, lng: body.startLocation.lng },
          ...geocodedProps.map((p) => ({ lat: p.lat as number, lng: p.lng as number })),
        ];
        const matrix = await getDistanceMatrix(waypoints, waypoints, apiKey);
        if (matrix) distanceMatrix = matrix;
      }
    }

    const route = optimizeRoute(body.properties, body.startLocation, startTime, distanceMatrix);
    const validation = validateWorkingHours(route);

    return NextResponse.json({
      route,
      warnings: validation.warnings,
      usedDistanceMatrix: distanceMatrix !== undefined,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ルート最適化に失敗しました。';
    console.error('Route optimize API error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
