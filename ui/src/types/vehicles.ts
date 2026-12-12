//? Types
import type { TravelMode } from "./trip";

export type VehicleResponse = {
  vehicleId: number;
  tripId: number;
  type: TravelMode;
  driverId: number;
  username: string;
};
