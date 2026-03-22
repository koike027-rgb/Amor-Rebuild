'use client';

import { useEffect, useRef, useCallback } from 'react';
import { InspectionProperty, RouteResult, StartLocation } from '@/lib/types';

interface MapViewProps {
  properties: InspectionProperty[];
  route: RouteResult | null;
  startLocation: StartLocation;
}

declare global {
  interface Window {
    google: typeof google;
    initGoogleMaps: () => void;
  }
}

const GOOGLE_MAPS_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';

export default function MapView({ properties, route, startLocation }: MapViewProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<google.maps.Marker[]>([]);
  const directionsRendererRef = useRef<google.maps.DirectionsRenderer | null>(null);
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);
  const isLoadingRef = useRef(false);

  const initMap = useCallback(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    mapInstanceRef.current = new window.google.maps.Map(mapRef.current, {
      center: { lat: startLocation.lat, lng: startLocation.lng },
      zoom: 12,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
      zoomControl: true,
      styles: [
        {
          featureType: 'poi',
          elementType: 'labels',
          stylers: [{ visibility: 'off' }],
        },
      ],
    });

    infoWindowRef.current = new window.google.maps.InfoWindow();
  }, [startLocation]);

  const loadGoogleMaps = useCallback(() => {
    if (window.google?.maps) {
      initMap();
      return;
    }

    if (isLoadingRef.current) return;
    isLoadingRef.current = true;

    if (!GOOGLE_MAPS_API_KEY) {
      console.warn('Google Maps APIキーが設定されていません。地図は表示されません。');
      return;
    }

    window.initGoogleMaps = () => {
      isLoadingRef.current = false;
      initMap();
    };

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_API_KEY}&language=ja&region=JP&callback=initGoogleMaps`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      isLoadingRef.current = false;
      console.error('Google Maps スクリプトの読み込みに失敗しました。');
    };
    document.head.appendChild(script);
  }, [initMap]);

  // Initialize map
  useEffect(() => {
    loadGoogleMaps();
  }, [loadGoogleMaps]);

  // Clear markers helper
  const clearMarkers = useCallback(() => {
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    if (directionsRendererRef.current) {
      directionsRendererRef.current.setMap(null);
      directionsRendererRef.current = null;
    }
    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }
  }, []);

  // Create a numbered SVG marker icon
  const createNumberedIcon = useCallback((number: number, color: string = '#2563eb') => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40">
        <path d="M16 0C7.163 0 0 7.163 0 16c0 10 16 24 16 24S32 26 32 16C32 7.163 24.837 0 16 0z" fill="${color}"/>
        <circle cx="16" cy="16" r="11" fill="white"/>
        <text x="16" y="21" text-anchor="middle" font-size="12" font-weight="bold" fill="${color}" font-family="Arial">${number}</text>
      </svg>
    `;
    return {
      url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
      scaledSize: new window.google.maps.Size(32, 40),
      anchor: new window.google.maps.Point(16, 40),
    };
  }, []);

  const createStartIcon = useCallback(() => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40">
        <path d="M16 0C7.163 0 0 7.163 0 16c0 10 16 24 16 24S32 26 32 16C32 7.163 24.837 0 16 0z" fill="#4b5563"/>
        <circle cx="16" cy="16" r="11" fill="white"/>
        <text x="16" y="21" text-anchor="middle" font-size="14" font-weight="bold" fill="#4b5563" font-family="Arial">S</text>
      </svg>
    `;
    return {
      url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
      scaledSize: new window.google.maps.Size(32, 40),
      anchor: new window.google.maps.Point(16, 40),
    };
  }, []);

  // Update markers when properties or route changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !window.google?.maps) return;

    clearMarkers();

    const bounds = new window.google.maps.LatLngBounds();
    let hasPoints = false;

    // Start location marker
    const startMarker = new window.google.maps.Marker({
      position: { lat: startLocation.lat, lng: startLocation.lng },
      map,
      title: startLocation.name,
      icon: createStartIcon(),
      zIndex: 1000,
    });

    startMarker.addListener('click', () => {
      if (infoWindowRef.current) {
        infoWindowRef.current.setContent(`
          <div style="font-family: 'Noto Sans JP', sans-serif; padding: 4px;">
            <p style="font-weight: bold; margin: 0 0 4px;">${startLocation.name}</p>
            <p style="color: #6b7280; font-size: 12px; margin: 0;">出発地点</p>
          </div>
        `);
        infoWindowRef.current.open(map, startMarker);
      }
    });

    markersRef.current.push(startMarker);
    bounds.extend({ lat: startLocation.lat, lng: startLocation.lng });
    hasPoints = true;

    // Use route order if available, otherwise use properties order
    const displayProperties = route
      ? route.properties
      : properties.filter((p) => p.lat && p.lng);

    displayProperties.forEach((property, index) => {
      if (property.lat === undefined || property.lng === undefined) return;

      const position = { lat: property.lat, lng: property.lng };
      const order = route ? (property.order ?? index + 1) : index + 1;
      const included = property.included !== false;

      const marker = new window.google.maps.Marker({
        position,
        map,
        title: property.propertyName,
        icon: included ? createNumberedIcon(order) : createNumberedIcon(order, '#9ca3af'),
        zIndex: 100 - order,
      });

      const infoContent = `
        <div style="font-family: 'Noto Sans JP', sans-serif; padding: 4px; min-width: 200px;">
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
            <span style="background: #2563eb; color: white; border-radius: 50%; width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: bold; flex-shrink: 0;">${order}</span>
            <p style="font-weight: bold; margin: 0; font-size: 14px;">${property.propertyName}</p>
          </div>
          <p style="color: #6b7280; font-size: 12px; margin: 0 0 4px;">${property.address}</p>
          <p style="color: #6b7280; font-size: 12px; margin: 0 0 4px;">依頼者: ${property.clientName}</p>
          <p style="color: #374151; font-size: 12px; margin: 0 0 4px;">検査時間: ${property.inspectionDuration}分</p>
          ${property.arrivalTime ? `<p style="color: #1d4ed8; font-size: 12px; margin: 0 0 2px;">到着: ${property.arrivalTime}</p>` : ''}
          ${property.departureTime ? `<p style="color: #15803d; font-size: 12px; margin: 0;">出発: ${property.departureTime}</p>` : ''}
        </div>
      `;

      marker.addListener('click', () => {
        if (infoWindowRef.current) {
          infoWindowRef.current.setContent(infoContent);
          infoWindowRef.current.open(map, marker);
        }
      });

      markersRef.current.push(marker);
      bounds.extend(position);
      hasPoints = true;
    });

    // Draw route polyline if route exists
    if (route && route.properties.length > 1) {
      const points: google.maps.LatLngLiteral[] = [
        { lat: startLocation.lat, lng: startLocation.lng },
        ...route.properties
          .filter((p) => p.lat !== undefined && p.lng !== undefined)
          .map((p) => ({ lat: p.lat!, lng: p.lng! })),
      ];

      polylineRef.current = new window.google.maps.Polyline({
        path: points,
        geodesic: true,
        strokeColor: '#3b82f6',
        strokeOpacity: 0.7,
        strokeWeight: 3,
        map,
        icons: [
          {
            icon: {
              path: window.google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
              scale: 3,
              fillColor: '#3b82f6',
              fillOpacity: 1,
              strokeWeight: 0,
            },
            offset: '50%',
            repeat: '100px',
          },
        ],
      });
    }

    // Fit bounds
    if (hasPoints) {
      map.fitBounds(bounds, { top: 50, right: 50, bottom: 50, left: 50 });

      // Ensure minimum zoom level
      const listener = window.google.maps.event.addListenerOnce(map, 'bounds_changed', () => {
        const zoom = map.getZoom();
        if (zoom && zoom > 16) {
          map.setZoom(16);
        }
      });
      // Clean up listener after 2 seconds to avoid memory leaks
      setTimeout(() => window.google.maps.event.removeListener(listener), 2000);
    }
  }, [properties, route, startLocation, clearMarkers, createNumberedIcon, createStartIcon]);

  const hasApiKey = !!GOOGLE_MAPS_API_KEY;

  return (
    <div className="w-full h-full relative bg-gray-100">
      {!hasApiKey && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-50 z-10">
          <svg className="w-16 h-16 text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
          </svg>
          <p className="text-gray-500 font-medium text-sm">地図を表示するには</p>
          <p className="text-gray-400 text-xs mt-1">
            <code className="bg-gray-100 px-1 rounded">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> を設定してください
          </p>
        </div>
      )}
      <div ref={mapRef} className="w-full h-full" />

      {/* Map legend */}
      {(properties.some((p) => p.lat && p.lng) || route) && (
        <div className="absolute bottom-4 left-4 bg-white rounded-lg shadow-md border border-gray-200 p-3 text-xs">
          <p className="font-semibold text-gray-700 mb-2">凡例</p>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-gray-600 flex items-center justify-center text-white text-xs font-bold">S</div>
              <span className="text-gray-600">出発地点</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold">1</div>
              <span className="text-gray-600">検査物件（順番）</span>
            </div>
            {route && (
              <div className="flex items-center gap-2">
                <div className="w-8 h-0.5 bg-blue-400 relative">
                  <div className="absolute right-0 top-1/2 transform -translate-y-1/2 w-0 h-0 border-l-4 border-l-blue-400 border-y-2 border-y-transparent"></div>
                </div>
                <span className="text-gray-600">ルート</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
