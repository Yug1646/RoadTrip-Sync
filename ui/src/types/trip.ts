//? Types
import type { VehicleResponse } from "./vehicles";

export type TripStatus = "active" | "planned" | "completed";

export type TravelMode =
  | "car"
  | "motorcycle"
  | "public_transport"
  | "walk"
  | "other";

export type TripMember = {
  initial: string;
};

export type Trip = {
  id: string;
  name: string;
  startLocation: string;
  endLocation: string;
  status: TripStatus;
  createdBy?: number;
  hostName?: string;
  dateLabel: string;
  footerText: string;
  footerAction: string;
  milesLeft?: number;
  members?: TripMember[];
  extraMembers?: number;
};

export type TripResponse = {
  id: number;
  name: string;
  joinCode: string;
  startLocation: string;
  endLocation: string;
  createdBy: number;
  status: TripStatus;
  startLat?: number | null;
  startLng?: number | null;
  endLat?: number | null;
  endLng?: number | null;
  hostName?: string;
};

export type CreateTripPayload = {
  name: string;
  startLocation: string;
  endLocation: string;
  type: TravelMode;
  startLat?: number;
  startLng?: number;
  endLat?: number;
  endLng?: number;
};

export type JoinTripPayload = {
  joinCode: string;
  type: TravelMode;
};

export type JoinTripResponse = {
  trip: TripResponse;
  vehicle: VehicleResponse;
};

export type UpdateTripPayload = {
  name?: string;
  status?: TripStatus;
  startLocation?: string;
  endLocation?: string;
};
