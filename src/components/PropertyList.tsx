'use client';

import { useState } from 'react';
import { InspectionProperty, RouteResult } from '@/lib/types';

interface PropertyListProps {
  properties: InspectionProperty[];
  onChange: (properties: InspectionProperty[]) => void;
  route: RouteResult | null;
}

export default function PropertyList({ properties, onChange, route }: PropertyListProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDuration, setEditDuration] = useState<string>('');

  const routeMap = new Map<string, InspectionProperty>();
  if (route) {
    route.properties.forEach((p) => routeMap.set(p.id, p));
  }

  const handleToggle = (id: string) => {
    onChange(
      properties.map((p) => (p.id === id ? { ...p, included: p.included === false ? true : false } : p))
    );
  };

  const handleToggleAll = (included: boolean) => {
    onChange(properties.map((p) => ({ ...p, included })));
  };

  const startEdit = (property: InspectionProperty) => {
    setEditingId(property.id);
    setEditDuration(String(property.inspectionDuration));
  };

  const commitEdit = (id: string) => {
    const duration = parseInt(editDuration, 10);
    if (!isNaN(duration) && duration > 0) {
      onChange(properties.map((p) => (p.id === id ? { ...p, inspectionDuration: duration } : p)));
    }
    setEditingId(null);
  };

  const handleRemove = (id: string) => {
    onChange(properties.filter((p) => p.id !== id));
  };

  const includedCount = properties.filter((p) => p.included !== false).length;

  return (
    <div className="p-3 space-y-2">
      {/* Bulk actions */}
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>{includedCount}/{properties.length} 件選択中</span>
        <div className="flex gap-2">
          <button
            onClick={() => handleToggleAll(true)}
            className="text-blue-600 hover:text-blue-800 underline"
          >
            全選択
          </button>
          <span>/</span>
          <button
            onClick={() => handleToggleAll(false)}
            className="text-blue-600 hover:text-blue-800 underline"
          >
            全解除
          </button>
        </div>
      </div>

      {/* Property cards */}
      {properties.map((property) => {
        const routeInfo = routeMap.get(property.id);
        const included = property.included !== false;

        return (
          <div
            key={property.id}
            className={`rounded-lg border transition-all ${
              included
                ? 'bg-white border-gray-200 shadow-sm'
                : 'bg-gray-50 border-gray-100 opacity-60'
            }`}
          >
            <div className="p-3">
              <div className="flex items-start gap-2">
                {/* Checkbox */}
                <input
                  type="checkbox"
                  checked={included}
                  onChange={() => handleToggle(property.id)}
                  className="mt-1 w-4 h-4 text-blue-600 rounded border-gray-300 cursor-pointer"
                />

                {/* Order badge */}
                {routeInfo?.order !== undefined ? (
                  <span className="mt-0.5 flex-shrink-0 w-5 h-5 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                    {routeInfo.order}
                  </span>
                ) : (
                  <span className="mt-0.5 flex-shrink-0 w-5 h-5 rounded-full border-2 border-gray-300 text-xs flex items-center justify-center text-gray-400">
                    {property.lat && property.lng ? '○' : '?'}
                  </span>
                )}

                {/* Property info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-1">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {property.propertyName}
                    </p>
                    <button
                      onClick={() => handleRemove(property.id)}
                      className="flex-shrink-0 text-gray-300 hover:text-red-500 transition-colors"
                      title="削除"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  <p className="text-xs text-gray-500 truncate mt-0.5">{property.address || '住所未設定'}</p>

                  <div className="flex items-center gap-3 mt-1.5">
                    <span className="text-xs text-gray-400">
                      {property.clientName || '依頼者未設定'}
                    </span>

                    {/* Geocode status */}
                    {property.lat && property.lng ? (
                      <span className="text-xs text-green-600 flex items-center gap-0.5">
                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                        測位済
                      </span>
                    ) : (
                      <span className="text-xs text-amber-500 flex items-center gap-0.5">
                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                        </svg>
                        未測位
                      </span>
                    )}
                  </div>

                  {/* Duration */}
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-xs text-gray-500">検査時間:</span>
                    {editingId === property.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          value={editDuration}
                          onChange={(e) => setEditDuration(e.target.value)}
                          onBlur={() => commitEdit(property.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(property.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="w-16 text-xs border border-blue-400 rounded px-1.5 py-0.5 focus:outline-none"
                          min="1"
                          autoFocus
                        />
                        <span className="text-xs text-gray-500">分</span>
                      </div>
                    ) : (
                      <button
                        onClick={() => startEdit(property)}
                        className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 group"
                      >
                        <span className="font-medium">{property.inspectionDuration}分</span>
                        <svg className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                      </button>
                    )}
                  </div>

                  {/* Route times */}
                  {routeInfo?.arrivalTime && (
                    <div className="flex items-center gap-3 mt-1.5 text-xs">
                      <span className="text-gray-500">
                        到着: <span className="font-medium text-blue-700">{routeInfo.arrivalTime}</span>
                      </span>
                      <span className="text-gray-500">
                        出発: <span className="font-medium text-green-700">{routeInfo.departureTime}</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
