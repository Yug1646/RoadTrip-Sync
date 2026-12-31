//? Services
import { apiFetch } from "./api";

//? Types
export type VehicleLocation = {
  vehicleId: number;
  type: string;
  driverId: number;
  latitude: number | null;
  longitude: number | null;
  updatedAt: string;
};

//? Last known position of every vehicle in the trip — powers instant
//? badge restore when entering the Live Map (no waiting for updates)
export async function getTripLocations(
  tripId: string,
): Promise<VehicleLocation[]> {
  return apiFetch<VehicleLocation[]>(`/api/trips/${tripId}/locations`);
}
