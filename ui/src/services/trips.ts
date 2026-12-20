//? Services
import { apiFetch } from "./api";

//? Types
import type {
  CreateTripPayload,
  JoinTripPayload,
  JoinTripResponse,
  Trip,
  TripResponse,
  UpdateTripPayload,
} from "@/types/trip";
import type { VehicleResponse } from "@/types/vehicles";

function toTrip(response: TripResponse): Trip {
  return {
    id: String(response.id),
    name: response.name,
    startLocation: response.startLocation,
    endLocation: response.endLocation,
    status: response.status,
    createdBy: response.createdBy,
    hostName: response.hostName,
    dateLabel: "",
    footerText: "",
    footerAction: "",
  };
}

export async function getMyTrips(): Promise<Trip[]> {
  const data = await apiFetch<TripResponse[]>("/api/trips");
  return data.map(toTrip);
}

export async function getTripById(tripId: string): Promise<TripResponse> {
  return apiFetch<TripResponse>(`/api/trips/${tripId}`);
}

export async function getTripVehicles(
  tripId: string,
): Promise<VehicleResponse[]> {
  return apiFetch<VehicleResponse[]>(`/api/trips/${tripId}/vehicles`);
}

export async function createTrip(
  payload: CreateTripPayload,
): Promise<TripResponse> {
  return apiFetch<TripResponse>("/api/trips", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function joinTrip(
  payload: JoinTripPayload,
): Promise<JoinTripResponse> {
  return apiFetch<JoinTripResponse>("/api/trips/join", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateTrip(
  tripId: string,
  payload: UpdateTripPayload,
): Promise<TripResponse> {
  return apiFetch<TripResponse>(`/api/trips/${tripId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteTrip(tripId: string): Promise<void> {
  await apiFetch<void>(`/api/trips/${tripId}`, { method: "DELETE" });
}
