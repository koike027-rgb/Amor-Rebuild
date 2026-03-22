import { google } from 'googleapis';
import { InspectionProperty, SpreadsheetRow } from './types';

/**
 * Creates an authenticated Google API client.
 * Uses service account if credentials are provided, otherwise falls back to API key.
 */
function getAuthClient() {
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const serviceAccountKeyBase64 = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;

  if (serviceAccountEmail && serviceAccountKeyBase64) {
    try {
      const keyJson = Buffer.from(serviceAccountKeyBase64, 'base64').toString('utf-8');
      const key = JSON.parse(keyJson);

      const auth = new google.auth.GoogleAuth({
        credentials: {
          client_email: serviceAccountEmail,
          private_key: key.private_key || key,
        },
        scopes: [
          'https://www.googleapis.com/auth/drive.readonly',
          'https://www.googleapis.com/auth/spreadsheets.readonly',
        ],
      });
      return auth;
    } catch (err) {
      console.error('Failed to parse service account key:', err);
    }
  }

  return null;
}

/**
 * Extracts file ID from a Google Drive URL or returns the string as-is if it looks like an ID.
 */
export function extractFileId(input: string): string {
  // Handle full Google Drive URLs
  const patterns = [
    /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/,
    /\/file\/d\/([a-zA-Z0-9-_]+)/,
    /id=([a-zA-Z0-9-_]+)/,
    /\/d\/([a-zA-Z0-9-_]+)/,
  ];

  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match) {
      return match[1];
    }
  }

  // Assume it's already a file ID
  return input.trim();
}

/**
 * Parse a spreadsheet row into an InspectionProperty.
 * Supports Japanese column headers:
 *   物件名 (property name), 住所 (address), 依頼者名 (client name), 検査時間(分) (duration in minutes)
 */
function parseRow(
  row: string[],
  headers: string[],
  index: number
): InspectionProperty | null {
  const headerMap: { [key: string]: number } = {};

  // Map Japanese headers to column indices (flexible matching)
  headers.forEach((header, i) => {
    const h = header.trim();
    if (h.includes('物件名') || h === '物件') {
      headerMap['propertyName'] = i;
    } else if (h.includes('住所') || h.includes('address')) {
      headerMap['address'] = i;
    } else if (h.includes('依頼者') || h.includes('クライアント') || h.includes('client')) {
      headerMap['clientName'] = i;
    } else if (h.includes('検査時間') || h.includes('時間') || h.includes('duration')) {
      headerMap['duration'] = i;
    }
  });

  const getValue = (key: string, fallbackIndex: number): string => {
    const idx = headerMap[key] ?? fallbackIndex;
    return (row[idx] || '').trim();
  };

  const propertyName = getValue('propertyName', 0);
  const address = getValue('address', 1);
  const clientName = getValue('clientName', 2);
  const durationStr = getValue('duration', 3);

  // Skip empty rows
  if (!propertyName && !address) {
    return null;
  }

  const inspectionDuration = parseInt(durationStr, 10);

  return {
    id: `property-${index}-${Date.now()}`,
    propertyName: propertyName || `物件${index + 1}`,
    address: address || '',
    clientName: clientName || '',
    inspectionDuration: isNaN(inspectionDuration) ? 60 : inspectionDuration,
    included: true,
  };
}

/**
 * Fetch and parse a Google Spreadsheet into InspectionProperty array.
 */
export async function fetchSpreadsheetData(fileId: string): Promise<InspectionProperty[]> {
  const auth = getAuthClient();
  const apiKey = process.env.GOOGLE_DRIVE_API_KEY;

  let sheets;

  if (auth) {
    sheets = google.sheets({ version: 'v4', auth });
  } else if (apiKey) {
    sheets = google.sheets({ version: 'v4' });
  } else {
    throw new Error('Google API認証情報が設定されていません。');
  }

  try {
    // Get spreadsheet metadata to find sheets
    const spreadsheetParams: {
      spreadsheetId: string;
      includeGridData: boolean;
      key?: string;
    } = {
      spreadsheetId: fileId,
      includeGridData: false,
    };

    if (!auth && apiKey) {
      spreadsheetParams.key = apiKey;
    }

    const spreadsheet = await sheets.spreadsheets.get(spreadsheetParams);
    const sheetName = spreadsheet.data.sheets?.[0]?.properties?.title || 'Sheet1';

    // Fetch the values
    const valuesParams: {
      spreadsheetId: string;
      range: string;
      key?: string;
    } = {
      spreadsheetId: fileId,
      range: `${sheetName}!A:Z`,
    };

    if (!auth && apiKey) {
      valuesParams.key = apiKey;
    }

    const response = await sheets.spreadsheets.values.get(valuesParams);
    const rows = response.data.values;

    if (!rows || rows.length === 0) {
      throw new Error('スプレッドシートにデータが見つかりません。');
    }

    const headers = rows[0].map((h: unknown) => String(h));
    const properties: InspectionProperty[] = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i].map((cell: unknown) => String(cell));
      const property = parseRow(row, headers, i - 1);
      if (property) {
        properties.push(property);
      }
    }

    return properties;
  } catch (error: unknown) {
    if (error instanceof Error) {
      if (error.message.includes('404')) {
        throw new Error('指定されたスプレッドシートが見つかりません。ファイルIDを確認してください。');
      }
      if (error.message.includes('403') || error.message.includes('401')) {
        throw new Error('スプレッドシートへのアクセス権限がありません。共有設定を確認してください。');
      }
      throw new Error(`スプレッドシートの読み込みに失敗しました: ${error.message}`);
    }
    throw new Error('スプレッドシートの読み込みに失敗しました。');
  }
}

/**
 * Parse CSV text data into InspectionProperty array (for testing without Drive API).
 */
export function parseCSVData(csvText: string): InspectionProperty[] {
  const lines = csvText.trim().split('\n');
  if (lines.length < 2) {
    throw new Error('CSVデータが空または不正なフォーマットです。');
  }

  const headers = lines[0].split(',').map((h) => h.trim().replace(/"/g, ''));
  const properties: InspectionProperty[] = [];

  for (let i = 1; i < lines.length; i++) {
    const row = lines[i].split(',').map((cell) => cell.trim().replace(/"/g, ''));
    const property = parseRow(row, headers, i - 1);
    if (property) {
      properties.push(property);
    }
  }

  return properties;
}

/**
 * Create sample data for demonstration purposes.
 */
export function createSampleData(): InspectionProperty[] {
  return [
    {
      id: 'sample-1',
      propertyName: '渋谷マンション',
      address: '東京都渋谷区渋谷2-1-1',
      clientName: '田中太郎',
      inspectionDuration: 60,
      included: true,
    },
    {
      id: 'sample-2',
      propertyName: '新宿オフィスビル',
      address: '東京都新宿区新宿3-1-1',
      clientName: '鈴木花子',
      inspectionDuration: 90,
      included: true,
    },
    {
      id: 'sample-3',
      propertyName: '池袋アパート',
      address: '東京都豊島区池袋2-2-2',
      clientName: '佐藤一郎',
      inspectionDuration: 45,
      included: true,
    },
    {
      id: 'sample-4',
      propertyName: '品川戸建て',
      address: '東京都品川区大崎1-1-1',
      clientName: '山田次郎',
      inspectionDuration: 120,
      included: true,
    },
    {
      id: 'sample-5',
      propertyName: '六本木タワー',
      address: '東京都港区六本木6-10-1',
      clientName: '伊藤三郎',
      inspectionDuration: 60,
      included: true,
    },
  ];
}
