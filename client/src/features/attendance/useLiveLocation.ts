import { useCallback, useState } from 'react';

export interface LiveCoords {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAtIso: string;
}

export type LocationStatus = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable';

export function formatCoordsNote(coords: LiveCoords | null, istTimeLabel: string): string {
  if (!coords) {
    return `Marked at ${istTimeLabel} (location unavailable)`;
  }
  const latDir = coords.latitude >= 0 ? 'N' : 'S';
  const lngDir = coords.longitude >= 0 ? 'E' : 'W';
  return `GPS ${Math.abs(coords.latitude).toFixed(5)}°${latDir}, ${Math.abs(coords.longitude).toFixed(5)}°${lngDir} (±${Math.round(coords.accuracyMeters)}m) · ${istTimeLabel}`;
}

export function formatCoordsLabel(coords: LiveCoords): string {
  const latDir = coords.latitude >= 0 ? 'N' : 'S';
  const lngDir = coords.longitude >= 0 ? 'E' : 'W';
  return `${Math.abs(coords.latitude).toFixed(5)}°${latDir}, ${Math.abs(coords.longitude).toFixed(5)}°${lngDir} (±${Math.round(coords.accuracyMeters)}m)`;
}

export function useLiveLocation() {
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [coords, setCoords] = useState<LiveCoords | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestLocation = useCallback((): Promise<LiveCoords | null> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unavailable');
      setError('This browser does not support GPS location.');
      return Promise.resolve(null);
    }

    setStatus('requesting');
    setError(null);

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next: LiveCoords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
            capturedAtIso: new Date().toISOString(),
          };
          setCoords(next);
          setStatus('granted');
          setError(null);
          resolve(next);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setStatus('denied');
            setError('Location access denied. Allow location in browser settings to mark attendance.');
          } else {
            setStatus('unavailable');
            setError('Could not read GPS location. Move to open signal and try again.');
          }
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 15_000 },
      );
    });
  }, []);

  return { status, coords, error, requestLocation };
}
