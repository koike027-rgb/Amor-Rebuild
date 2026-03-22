import { NextRequest, NextResponse } from 'next/server';
import { optimizeRoute, validateWorkingHours } from '@/lib/route-optimizer';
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

    const route = optimizeRoute(body.properties, body.startLocation, startTime);
    const validation = validateWorkingHours(route);

    return NextResponse.json({
      route,
      warnings: validation.warnings,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ルート最適化に失敗しました。';
    console.error('Route optimize API error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
