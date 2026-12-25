import { eq, and } from "drizzle-orm";
import { db } from "../../db/index.js";
import { trips, vehicles, users } from "../../db/schema.js";

//? Find Trip by id
export const findTripById = async (tripId: number) => {
  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId));
  return trip ?? null;
};

//? The driver's currently active trip, if any (1-active-trip rule)
export const findActiveTripForDriver = async (userId: number) => {
  const [row] = await db
    .select({ id: trips.id, name: trips.name })
    .from(trips)
    .innerJoin(vehicles, eq(vehicles.tripId, trips.id))
    .where(and(eq(vehicles.driverId, userId), eq(trips.status, "active")))
    .limit(1);
  return row ?? null;
};

//? All drivers of a trip, with their usernames
export const findDriversByTrip = async (tripId: number) => {
  return db
    .select({ driverId: vehicles.driverId, username: users.username })
    .from(vehicles)
    .innerJoin(users, eq(vehicles.driverId, users.id))
    .where(eq(vehicles.tripId, tripId));
};