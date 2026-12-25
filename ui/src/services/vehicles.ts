//? Services
import { apiFetch } from "./api";

//? Leave a trip: delete the driver's own vehicle row
export async function leaveTrip(
  tripId: string,
  vehicleId: number,
): Promise<void> {
  await apiFetch<void>(`/api/trips/${tripId}/vehicles/${vehicleId}`, {
    method: "DELETE",
  });
}
