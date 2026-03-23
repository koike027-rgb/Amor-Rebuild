'use client';

import { RouteResult, StartLocation } from '@/lib/types';
import { formatDuration, formatDistance } from '@/lib/google-maps';

interface RoutePanelProps {
  route: RouteResult | null;
  startLocation: StartLocation;
  warnings: string[];
}

export default function RoutePanel({ route, startLocation, warnings }: RoutePanelProps) {
  if (!route) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center text-gray-400">
        <svg className="w-16 h-16 mb-4 text-gray-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
        </svg>
        <p className="text-sm font-medium">ルートが未生成です</p>
        <p className="text-xs mt-1">住所をジオコーディングしてからルートを最適化してください</p>
      </div>
    );
  }

  const handleOpenGoogleMaps = () => {
    // 座標がある物件のみ使用
    const geocodedProps = route.properties.filter((p) => p.lat && p.lng);
    if (geocodedProps.length === 0) return;

    const origin = `${startLocation.lat},${startLocation.lng}`;
    const destination = `${geocodedProps[geocodedProps.length - 1].lat},${geocodedProps[geocodedProps.length - 1].lng}`;

    // 中間の経由地（最初と最後を除く、最大23件）
    const waypoints = geocodedProps
      .slice(0, -1)
      .slice(0, 23)
      .map((p) => `${p.lat},${p.lng}`)
      .join('|');

    const url = new URL('https://www.google.com/maps/dir/');
    url.searchParams.set('api', '1');
    url.searchParams.set('origin', origin);
    url.searchParams.set('destination', destination);
    if (waypoints) url.searchParams.set('waypoints', waypoints);
    url.searchParams.set('travelmode', 'driving');

    window.open(url.toString(), '_blank');
  };

  const handleExport = () => {
    const lines: string[] = [
      '現場検査ルートスケジュール',
      `出発地点: ${startLocation.name}`,
      `出発時刻: ${route.startTime}`,
      `終了時刻: ${route.endTime}`,
      `総距離: ${formatDistance(route.totalDistance)}`,
      `総時間: ${formatDuration(route.totalTime)}`,
      `件数: ${route.properties.length}件`,
      '',
      '--- タイムライン ---',
    ];

    route.properties.forEach((p) => {
      lines.push(`[${p.order}] ${p.propertyName}`);
      lines.push(`  住所: ${p.address}`);
      lines.push(`  依頼者: ${p.clientName}`);
      lines.push(`  到着: ${p.arrivalTime} / 出発: ${p.departureTime}`);
      lines.push(`  検査時間: ${p.inspectionDuration}分`);
      lines.push('');
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `検査ルート_${new Date().toLocaleDateString('ja-JP').replace(/\//g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-3 space-y-3">
      {/* Summary stats */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-blue-50 rounded-lg p-2.5 text-center">
          <p className="text-lg font-bold text-blue-700">{route.properties.length}</p>
          <p className="text-xs text-blue-600">件数</p>
        </div>
        <div className="bg-green-50 rounded-lg p-2.5 text-center">
          <p className="text-lg font-bold text-green-700">{formatDistance(route.totalDistance)}</p>
          <p className="text-xs text-green-600">総距離</p>
        </div>
        <div className="bg-purple-50 rounded-lg p-2.5 text-center">
          <p className="text-lg font-bold text-purple-700">{formatDuration(route.totalTime)}</p>
          <p className="text-xs text-purple-600">総時間</p>
        </div>
      </div>

      {/* Time range */}
      <div className="bg-gray-50 rounded-lg p-2.5 flex items-center justify-between">
        <div className="text-center">
          <p className="text-xs text-gray-500">出発</p>
          <p className="text-base font-bold text-gray-800">{route.startTime}</p>
        </div>
        <div className="flex-1 flex items-center justify-center px-3">
          <div className="flex-1 border-t-2 border-dashed border-gray-300 relative">
            <svg className="w-4 h-4 text-gray-400 absolute right-0 -top-2 -mr-1" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </div>
        </div>
        <div className="text-center">
          <p className="text-xs text-gray-500">終了予定</p>
          <p className="text-base font-bold text-gray-800">{route.endTime}</p>
        </div>
      </div>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg">
          <p className="text-xs font-semibold text-amber-700 mb-1 flex items-center gap-1">
            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            警告
          </p>
          {warnings.map((w, i) => (
            <p key={i} className="text-xs text-amber-600">{w}</p>
          ))}
        </div>
      )}

      {/* Timeline */}
      <div>
        <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">タイムライン</p>

        {/* Start point */}
        <div className="flex items-start gap-2 mb-1">
          <div className="flex-shrink-0 mt-1">
            <div className="w-6 h-6 rounded-full bg-gray-600 flex items-center justify-center">
              <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
              </svg>
            </div>
          </div>
          <div className="flex-1 pb-3 border-l-2 border-gray-200 pl-3 -ml-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-gray-700">{startLocation.name}</p>
              <p className="text-sm font-bold text-gray-800">{route.startTime}</p>
            </div>
            <p className="text-xs text-gray-400">出発地点</p>
          </div>
        </div>

        {/* Properties */}
        {route.properties.map((property, index) => {
          const segment = route.segments[index];
          const isLast = index === route.properties.length - 1;

          return (
            <div key={property.id} className="relative">
              {/* Travel segment */}
              {segment && (
                <div className="flex items-center gap-2 mb-1 ml-3">
                  <div className="w-0 border-l-2 border-dashed border-blue-200 h-5 ml-0" />
                  <span className="text-xs text-blue-400 flex items-center gap-1">
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" />
                    </svg>
                    {formatDistance(segment.distance)} · {segment.travelTime}分
                  </span>
                </div>
              )}

              {/* Property card */}
              <div className="flex items-start gap-2 mb-1">
                <div className="flex-shrink-0 mt-1 z-10">
                  <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold">
                    {property.order}
                  </div>
                </div>
                <div className={`flex-1 pb-3 ${!isLast ? 'border-l-2 border-gray-200' : ''} pl-3 -ml-3`}>
                  <div className="bg-white rounded-lg border border-gray-100 p-2.5 shadow-sm">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">{property.propertyName}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{property.clientName}</p>
                        <p className="text-xs text-gray-400 truncate mt-0.5">{property.address}</p>
                      </div>
                      <div className="text-right flex-shrink-0 ml-2">
                        <p className="text-xs text-blue-700 font-medium">到着 {property.arrivalTime}</p>
                        <p className="text-xs text-gray-400 my-0.5">検査 {property.inspectionDuration}分</p>
                        <p className="text-xs text-green-700 font-medium">出発 {property.departureTime}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Action buttons */}
      <div className="flex gap-2">
        <button
          onClick={handleOpenGoogleMaps}
          disabled={route.properties.filter((p) => p.lat && p.lng).length === 0}
          className="flex-1 py-2 px-3 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1.5"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          マップで開く
        </button>
        <button
          onClick={handleExport}
          className="flex-1 py-2 px-3 bg-gray-800 text-white text-sm font-medium rounded-lg hover:bg-gray-900 transition-colors flex items-center justify-center gap-1.5"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          エクスポート
        </button>
      </div>
    </div>
  );
}
