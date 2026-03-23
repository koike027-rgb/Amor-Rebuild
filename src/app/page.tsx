'use client';

import { useState, useCallback } from 'react';
import { InspectionProperty, RouteResult, StartLocation } from '@/lib/types';
import DriveImport from '@/components/DriveImport';
import PropertyList from '@/components/PropertyList';
import MapView from '@/components/MapView';
import RoutePanel from '@/components/RoutePanel';

const DEFAULT_START_LOCATION: StartLocation = {
  id: 'start',
  name: '会社（上田）',
  lat: 36.4031,
  lng: 138.2492,
  address: '長野県上田市下丸子388-1',
};

export default function HomePage() {
  const [properties, setProperties] = useState<InspectionProperty[]>([]);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [startLocation, setStartLocation] = useState<StartLocation>(DEFAULT_START_LOCATION);
  const [startTime, setStartTime] = useState('09:00');
  const [loading, setLoading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'list' | 'route'>('list');

  const handleImport = useCallback((imported: InspectionProperty[]) => {
    setProperties(imported);
    setRoute(null);
    setError(null);
    setActiveTab('list');
  }, []);

  const handlePropertyChange = useCallback((updated: InspectionProperty[]) => {
    setProperties(updated);
    setRoute(null);
  }, []);

  const handleGeocode = useCallback(async () => {
    const toGeocode = properties.filter((p) => p.included !== false);
    if (toGeocode.length === 0) {
      setError('対象の物件が選択されていません。');
      return;
    }

    setGeocoding(true);
    setError(null);

    try {
      const res = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ properties }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ジオコーディングに失敗しました。');

      setProperties(data.properties);

      if (data.errors && data.errors.length > 0) {
        setError(`一部の住所のジオコーディングに失敗しました:\n${data.errors.join('\n')}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ジオコーディングに失敗しました。');
    } finally {
      setGeocoding(false);
    }
  }, [properties]);

  const handleOptimize = useCallback(async () => {
    const includedProperties = properties.filter((p) => p.included !== false);
    if (includedProperties.length === 0) {
      setError('対象の物件が選択されていません。');
      return;
    }

    const geocodedCount = includedProperties.filter((p) => p.lat && p.lng).length;
    if (geocodedCount === 0) {
      setError('住所のジオコーディングを先に行ってください。');
      return;
    }

    setOptimizing(true);
    setError(null);

    try {
      const res = await fetch('/api/route-optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          properties,
          startLocation,
          startTime,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ルート最適化に失敗しました。');

      setRoute(data.route);
      setWarnings(data.warnings || []);
      setActiveTab('route');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ルート最適化に失敗しました。');
    } finally {
      setOptimizing(false);
    }
  }, [properties, startLocation, startTime]);

  const handleGeocodeStartLocation = useCallback(async () => {
    const address = startLocation.address;
    if (!address) {
      setError('出発地点の住所を入力してください。');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 物件1件として geocode API に渡す
      const tempProperty = {
        id: '__start__',
        propertyName: '出発地点',
        address,
        clientName: '',
        inspectionDuration: 0,
        included: true,
      };
      const res = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ properties: [tempProperty] }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ジオコーディングに失敗しました。');

      const geocoded = data.properties[0];
      if (geocoded.lat && geocoded.lng) {
        setStartLocation((prev) => ({ ...prev, lat: geocoded.lat, lng: geocoded.lng }));
      } else {
        setError(`住所「${address}」の座標を取得できませんでした。`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '出発地点のジオコーディングに失敗しました。');
    } finally {
      setLoading(false);
    }
  }, [startLocation.address]);

  const handleUseCurrentLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setError('このブラウザでは現在地の取得がサポートされていません。');
      return;
    }

    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setStartLocation({
          id: 'current',
          name: '現在地',
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setLoading(false);
      },
      () => {
        setError('現在地の取得に失敗しました。');
        setLoading(false);
      }
    );
  }, []);

  const geocodedCount = properties.filter((p) => p.lat && p.lng).length;
  const includedCount = properties.filter((p) => p.included !== false).length;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-full px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
              </svg>
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-900">現場検査ルート最適化</h1>
              <p className="text-xs text-gray-500">Google Drive連携 · 最近傍法ルート最適化</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {properties.length > 0 && (
              <div className="flex items-center gap-3 text-sm text-gray-600">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                  {properties.length}件
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                  {geocodedCount}件ジオコード済
                </span>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden" style={{ height: 'calc(100vh - 57px)' }}>
        {/* Left Panel */}
        <div className="w-96 flex flex-col bg-white border-r border-gray-200 overflow-hidden">
          {/* Drive Import */}
          <div className="p-3 border-b border-gray-100">
            <DriveImport onImport={handleImport} loading={loading || geocoding || optimizing} />
          </div>

          {/* Start Location & Time Settings */}
          {properties.length > 0 && (
            <div className="p-3 border-b border-gray-100 bg-gray-50">
              <h3 className="text-xs font-semibold text-gray-600 mb-2 uppercase tracking-wide">ルート設定</h3>
              <div className="space-y-2">
                <div>
                  <label className="text-xs text-gray-500 block mb-1">出発時刻</label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 block mb-1">出発地点</label>
                  <input
                    type="text"
                    value={startLocation.name}
                    onChange={(e) =>
                      setStartLocation((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="出発地点名"
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500 mb-1"
                  />
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={startLocation.address || ''}
                      onChange={(e) =>
                        setStartLocation((prev) => ({ ...prev, address: e.target.value }))
                      }
                      placeholder="住所を入力して座標を取得"
                      className="flex-1 text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      onClick={handleGeocodeStartLocation}
                      disabled={loading || !startLocation.address}
                      title="住所から座標を取得"
                      className="px-2 py-1.5 bg-blue-50 border border-blue-300 rounded-lg hover:bg-blue-100 disabled:opacity-50 transition-colors"
                    >
                      <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                    </button>
                    <button
                      onClick={handleUseCurrentLocation}
                      disabled={loading}
                      title="現在地を使用"
                      className="px-2 py-1.5 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 disabled:opacity-50 transition-colors"
                    >
                      <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    </button>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    緯度: {startLocation.lat.toFixed(4)}, 経度: {startLocation.lng.toFixed(4)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Tab Navigation */}
          {properties.length > 0 && (
            <div className="flex border-b border-gray-200">
              <button
                onClick={() => setActiveTab('list')}
                className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                  activeTab === 'list'
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                物件リスト ({includedCount})
              </button>
              <button
                onClick={() => setActiveTab('route')}
                className={`flex-1 py-2.5 text-sm font-medium transition-colors ${
                  activeTab === 'route'
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                ルート{route ? ` (${route.properties.length}件)` : ''}
              </button>
            </div>
          )}

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto">
            {properties.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full p-8 text-center text-gray-400">
                <svg className="w-16 h-16 mb-4 text-gray-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                </svg>
                <p className="text-sm font-medium">物件データがありません</p>
                <p className="text-xs mt-1">Google DriveのURLを入力するか、サンプルデータを使用してください</p>
              </div>
            ) : (
              <>
                {activeTab === 'list' && (
                  <PropertyList
                    properties={properties}
                    onChange={handlePropertyChange}
                    route={route}
                  />
                )}
                {activeTab === 'route' && (
                  <RoutePanel route={route} startLocation={startLocation} warnings={warnings} />
                )}
              </>
            )}
          </div>

          {/* Action Buttons */}
          {properties.length > 0 && (
            <div className="p-3 border-t border-gray-200 space-y-2">
              {error && (
                <div className="p-2 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 whitespace-pre-line">
                  {error}
                </div>
              )}
              <button
                onClick={handleGeocode}
                disabled={geocoding || optimizing || loading}
                className="w-full py-2 px-4 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {geocoding ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    ジオコーディング中...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    </svg>
                    住所をジオコーディング ({geocodedCount}/{includedCount})
                  </>
                )}
              </button>
              <button
                onClick={handleOptimize}
                disabled={geocoding || optimizing || loading || geocodedCount === 0}
                className="w-full py-2 px-4 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {optimizing ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    ルート最適化中...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                    </svg>
                    ルートを最適化
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Right Panel - Map */}
        <div className="flex-1 relative">
          <MapView
            properties={properties}
            route={route}
            startLocation={startLocation}
          />
        </div>
      </div>
    </div>
  );
}
