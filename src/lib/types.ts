export interface InspectionProperty {
  id: string;
  address: string;
  propertyName: string;
  clientName: string;
  inspectionDuration: number; // minutes
  scheduledTime?: string; // HH:MM
  lat?: number;
  lng?: number;
  order?: number;
  included?: boolean;
  arrivalTime?: string; // HH:MM
  departureTime?: string; // HH:MM
}

export interface RouteResult {
  properties: InspectionProperty[];
  totalDistance: number; // km
  totalTime: number; // minutes
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  segments: RouteSegment[];
}

export interface RouteSegment {
  from: InspectionProperty | StartLocation;
  to: InspectionProperty;
  distance: number; // km
  travelTime: number; // minutes
}

export interface StartLocation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  address?: string;
}

export interface DriveImportState {
  fileId: string;
  loading: boolean;
  error: string | null;
}

export interface GeocodeRequest {
  properties: InspectionProperty[];
}

export interface GeocodeResponse {
  properties: InspectionProperty[];
  errors: string[];
}

export interface RouteOptimizeRequest {
  properties: InspectionProperty[];
  startLocation: StartLocation;
  startTime: string; // HH:MM
}

export interface RouteOptimizeResponse {
  route: RouteResult;
}

export interface SpreadsheetRow {
  propertyName: string;
  address: string;
  clientName: string;
  inspectionDuration: number;
}

export type MapMarkerType = 'start' | 'property' | 'numbered';

export interface MapState {
  center: { lat: number; lng: number };
  zoom: number;
  markers: MapMarker[];
  route: RouteResult | null;
}

export interface MapMarker {
  id: string;
  position: { lat: number; lng: number };
  title: string;
  order?: number;
  type: MapMarkerType;
  property?: InspectionProperty;
}
