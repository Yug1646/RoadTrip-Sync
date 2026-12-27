export const toTripResponse = (trip: {
  id: number;
  name: string;
  joinCode: string;
  startLocation: string;
  endLocation: string;
  createdBy: number;
  status: string;
  startLat?: number | null;
  startLng?: number | null;
  endLat?: number | null;
  endLng?: number | null;
}) => ({
  id: trip.id,
  name: trip.name,
  joinCode: trip.joinCode,
  startLocation: trip.startLocation,
  endLocation: trip.endLocation,
  createdBy: trip.createdBy,
  status: trip.status,
  startLat: trip.startLat,
  startLng: trip.startLng,
  endLat: trip.endLat,
  endLng: trip.endLng,
});
