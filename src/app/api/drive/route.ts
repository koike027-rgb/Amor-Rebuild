import { NextRequest, NextResponse } from 'next/server';
import { fetchSpreadsheetData, extractFileId, createSampleData } from '@/lib/google-drive';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const fileId = searchParams.get('fileId');
  const useSample = searchParams.get('sample') === 'true';

  // Return sample data if requested
  if (useSample) {
    const sampleData = createSampleData();
    return NextResponse.json({
      properties: sampleData,
      count: sampleData.length,
      source: 'sample',
    });
  }

  if (!fileId) {
    return NextResponse.json(
      { error: 'ファイルIDが指定されていません。' },
      { status: 400 }
    );
  }

  try {
    const extractedId = extractFileId(fileId);

    if (!extractedId) {
      return NextResponse.json(
        { error: 'ファイルIDの形式が正しくありません。' },
        { status: 400 }
      );
    }

    const properties = await fetchSpreadsheetData(extractedId);

    if (properties.length === 0) {
      return NextResponse.json(
        { error: 'スプレッドシートに有効なデータが見つかりませんでした。' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      properties,
      count: properties.length,
      source: 'drive',
      fileId: extractedId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'データの取得に失敗しました。';
    console.error('Drive API error:', error);

    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
