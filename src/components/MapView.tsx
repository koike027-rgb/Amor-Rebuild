'use client';

import { useEffect, useRef, useCallback } from 'react';
import { InspectionProperty, RouteResult, StartLocation } from '@/lib/types';

interface MapViewProps {
  properties: InspectionProperty[];
  route: RouteResult | null;
  startLocation: StartLocation | null;
}

declare global {
  interface Window {
    google: typeof google;
    initMap: () => void;
  }
}

export default function MapView({ properties, route, startLocation }: MapViewProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<google.maps.Marker[]>([]);
  const polylineRef = useRef<google.maps.Polyline | null>(null);
  const infoWindowRef = useRef<google.maps.InfoWindow | null>(null);

  const clearMap = useCallback(() => {
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }
  }, []);

  const updateMapMarkers = useCallback(() => {
    if (!mapInstanceRef.current) return;
    clearMap();

    const map = mapInstanceRef.current;
    const bounds = new window.google.maps.LatLngBounds();
    let hasPoints = false;

    // Draw route polyline
    if (route && route.properties.length > 0) {
      const path: google.maps.LatLngLiteral[] = [];

      if (startLocation) {
        path.push({ lat: startLocation.lat, lng: startLocation.lng });
      }

      route.properties.forEach((p) => {
        if (p.lat && p.lng) {
          path.push({ lat: p.lat, lng: p.lng });
        }
      });

      if (path.length > 1) {
        polylineRef.current = new window.google.maps.Polyline({
          path,
          geodesic: true,
          strokeColor: '#2563EB',
          strokeOpacity: 0.8,
          strokeWeight: 3,
          map,
        });
      }
    }

    // Start location marker
    if (startLocation) {
      const marker = new window.google.maps.Marker({
        position: { lat: startLocation.lat, lng: startLocation.lng },
        map,
        title: startLocation.name,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: 10,
          fillColor: '#16a34a',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        },
        zIndex: 10,
      });
      markersRef.current.push(marker);
      bounds.extend({ lat: startLocation.lat, lng: startLocation.lng });
      hasPoints = true;
    }

    // Property markers
    const displayProperties = route ? route.properties : properties;
    displayProperties.forEach((property) => {
      if (!property.lat || !property.lng) return;

      const position = { lat: property.lat, lng: property.lng };
      const order = property.order;

      let icon: google.maps.Symbol | google.maps.Icon;
      if (order !== undefined) {
        // Numbered marker using SVG
        const svg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40">
            <path d="M16 0C7.163 0 0 7.163 0 16c0 9.613 14.4 24 16 24S32 25.613 32 16C32 7.163 24.837 0 16 0z" fill="#2563EB"/>
            <circle cx="16" cy="16" r="11" fill="white"/>
            <text x="16" y="21" font-family="Arial,sans-serif" font-size="${order >= 10 ? '11' : '13'}" font-weight="bold" fill="#2563EB" text-anchor="middle">${order}</text>
          </svg>
        `;
        icon = {
          url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
          scaledSize: new window.google.maps.Size(32, 40),
          anchor: new window.google.maps.Point(16, 40),
        };
      } else {
        icon = {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: 8,
          fillColor: '#6b7280',
          fillOpacity: 1,
          strokeColor: '#ffffff',
          strokeWeight: 2,
        };
      }

      const marker = new window.google.maps.Marker({
        position,
        map,
        title: property.propertyName,
        icon,
        zIndex: order ? order + 1 : 1,
      });

      // Info window
      const infoContent = `
        <div style="font-family: sans-serif; min-width: 160px; max-width: 220px;">
          <p style="font-weight: 700; font-size: 13px; margin: 0 0 4px;">${order ? `[${order}] ` : ''}${property.propertyName}</p>
          <p style="font-size: 11px; color: #555; margin: 0 0 2px;">${property.address}</p>
          ${property.clientName ? `<p style="font-size: 11px; color: #777; margin: 0 0 4px;">依頼者: ${property.clientName}</p>` : ''}
          ${
            property.arrivalTime
              ? `<div style="background: #eff6ff; border-radius: 6px; padding: 4px 8px; font-size: 11px; color: #1d4ed8;">
                  <p style="margin: 0;">到着: ${property.arrivalTime} / 出発: ${property.departureTime}</p>
                  <p style="margin: 0;">検査時間: ${property.inspectionDuration}分</p>
                </div>`
              : `<p style="font-size: 11px; color: #555; margin: 0;">検査時間: ${property.inspectionDuration}分</p>`
          }
        </div>
      `;

      marker.addListener('click', () => {
        if (infoWindowRef.current) {
          infoWindowRef.current.close();
        }
        infoWindowRef.current = new window.google.maps.InfoWindow({
          content: infoContent,
        });
        infoWindowRef.current.open(map, marker);
      });

      markersRef.current.push(marker);
      bounds.extend(position);
      hasPoints = true;
    });

    if (hasPoints) {
      map.fitBounds(bounds, { top: 50, right: 50, bottom: 50, left: 50 });
      const listener = window.google.maps.event.addListenerOnce(map, 'bounds_changed', () => {
        if (map.getZoom()! > 16) map.setZoom(16);
      });
      // Clean up listener
      setTimeout(() => window.google.maps.event.removeListener(listener), 2000);
    }
  }, [properties, route, startLocation, clearMap]);

  // Initialize map
  useEffect(() => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) return;

    const initMap = () => {
      if (!mapRef.current) return;
      mapInstanceRef.current = new window.google.maps.Map(mapRef.current, {
        center: { lat: 35.6762, lng: 139.6503 },
        zoom: 12,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true,
        zoomControl: true,
        styles: [
          { featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] },
        ],
      });
      updateMapMarkers();
    };

    if (window.google?.maps) {
      initMap();
      return;
    }

    window.initMap = initMap;
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&callback=initMap&language=ja&region=JP`;
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);

    return () => {
      const existing = document.querySelector(`script[src*="maps.googleapis.com"]`);
      if (existing) existing.remove();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update markers when data changes
  useEffect(() => {
    if (mapInstanceRef.current) {
      updateMapMarkers();
    }
  }, [updateMapMarkers]);

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  if (!apiKey) {
    return (
      <div className="w-full h-full bg-gray-100 rounded-xl flex items-center justify-center">
        <div className="text-center p-6">
          <svg
            className="w-12 h-12 text-gray-400 mx-auto mb-3"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
            />
          </svg>
          <p className="text-sm font-medium text-gray-600">Google Maps APIキー未設定</p>
          <p className="text-xs text-gray-400 mt-1">
            .env.localに NEXT_PUBLIC_GOOGLE_MAPS_API_KEY を設定してください
          </p>
        </div>
      </div>
    );
  }

  return <div ref={mapRef} className="w-full h-full rounded-xl overflow-hidden" />;
}
