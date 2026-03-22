'use client';

import { useState } from 'react';
import { InspectionProperty } from '@/lib/types';

interface DriveImportProps {
  onImport: (properties: InspectionProperty[]) => void;
  loading: boolean;
}

export default function DriveImport({ onImport, loading }: DriveImportProps) {
  const [fileInput, setFileInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleImport = async () => {
    if (!fileInput.trim()) {
      setError('Google DriveのURLまたはファイルIDを入力してください。');
      return;
    }
    setError(null);
    setImporting(true);
    try {
      const res = await fetch(`/api/drive?fileId=${encodeURIComponent(fileInput.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'インポートに失敗しました。');
      onImport(data.properties);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'インポートに失敗しました。');
    } finally {
      setImporting(false);
    }
  };

  const handleSample = async () => {
    setError(null);
    setImporting(true);
    try {
      const res = await fetch('/api/drive?sample=true');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'サンプルデータの取得に失敗しました。');
      onImport(data.properties);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'サンプルデータの取得に失敗しました。');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
      <h2 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
        <svg className="w-4 h-4 text-green-600" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12.01 2L2 7l10.01 5L22 7 12.01 2zm0 2.24L19.56 8 12 11.76 4.44 8l7.57-3.76zm-10 6.82l10 5 10-5v2l-10 5-10-5v-2z" />
        </svg>
        Google Drive インポート
      </h2>

      <div className="flex gap-2 mb-2">
        <input
          type="text"
          value={fileInput}
          onChange={(e) => setFileInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleImport()}
          placeholder="スプレッドシートのURL またはファイルID"
          className="flex-1 text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          disabled={importing || loading}
        />
        <button
          onClick={handleImport}
          disabled={importing || loading}
          className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
        >
          {importing ? '取得中...' : 'インポート'}
        </button>
      </div>

      <button
        onClick={handleSample}
        disabled={importing || loading}
        className="text-xs text-blue-600 hover:text-blue-800 underline disabled:opacity-50"
      >
        サンプルデータを使用する
      </button>

      {error && (
        <div className="mt-2 p-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="mt-3 p-2 bg-gray-50 rounded-lg text-xs text-gray-500">
        <p className="font-medium mb-1">スプレッドシートの形式：</p>
        <p>1行目（ヘッダー）: 物件名 / 住所 / 依頼者名 / 検査時間(分)</p>
      </div>
    </div>
  );
}
