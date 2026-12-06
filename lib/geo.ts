// 두 지점 사이 직선거리(km). '내 위치' 기능은 이 계산을 브라우저 안에서만 합니다(서버로 보내지 않음).
export type LatLng = { lat: number; lng: number };

export function distKm(a: LatLng, b: LatLng): number {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function fmtKm(km: number): string {
  return km < 1 ? `${Math.max(100, Math.round(km * 10) * 100)}m` : km < 10 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`;
}

// 대한민국 안인지 대략 확인(바다 섬 포함 넉넉하게)
export function inKorea(p: LatLng): boolean {
  return p.lat > 32.8 && p.lat < 38.9 && p.lng > 124 && p.lng < 132.2;
}
