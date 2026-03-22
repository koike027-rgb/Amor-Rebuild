import { NextRequest, NextResponse } from 'next/server';
import { geocodeProperties } from '@/lib/google-maps';
import { GeocodeRequest } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const body: GeocodeRequest = await request.json();

    if (!body.properties || !Array.isArray(body.properties)) {
      return NextResponse.json(
        { error: '物件リストが正しく指定されていません。' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Google Maps APIキーが設定されていません。' },
        { status: 500 }
      );
    }

    const result = await geocodeProperties(body.properties, apiKey);

    return NextResponse.json({
      properties: result.properties,
      errors: result.errors,
      geocodedCount: result.properties.filter((p) => p.lat && p.lng).length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ジオコーディングに失敗しました。';
    console.error('Geocode API error:', error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
