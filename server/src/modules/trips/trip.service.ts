import { eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { trips, vehicles, users } from "../../db/schema.js";
import { generateJoinCode } from "../../utils/joinCode.js";
import { AppError } from "../../utils/AppError.js";
import type {
  CreateTripInput,
  JoinTripInput,
  UpdateTripInput,
} from "./trip.schema.js";
import { toVehicleResponse } from "../../dto/vehicle.dto.js";
import { toTripResponse } from "../../dto/trip.dto.js";
import {
  findTripById,
  findActiveTripForDriver,
  findDriversByTrip,
} from "./trip.queries.js";
import { findUnitByTripAndDriver } from "../vehicles/vehicle.queries.js";

//? Create trip
export const createTrip = async (data: CreateTripInput, createdBy: number) => {
  const joinCode = generateJoinCode();
  return db.transaction(async (tx) => {
    const [trip] = await tx
      .insert(trips)
      .values({
        name: data.name,
        startLocation: data.startLocation,
        endLocation: data.endLocation,
        startLat: data.startLat ?? null,
        startLng: data.startLng ?? null,
        endLat: data.endLat ?? null,
        endLng: data.endLng ?? null,
        joinCode,
        createdBy,
        status: "planned",
      })
      .returning();
    const [vehicle] = await tx
      .insert(vehicles)
      .values({
        tripId: trip.id,
        driverId: createdBy,
        type: data.type,
      })
      .returning();
    return {
      ...toTripResponse(trip),
      joinCode,
      startLocation: trip.startLocation,
      endLocation: trip.endLocation,
      vehicle: toVehicleResponse(vehicle),
    };
  });
};

//? Join trip via Code
export const joinTrip = async (data: JoinTripInput, userId: number) => {
  const [trip] = await db
    .select()
    .from(trips)
    .where(eq(trips.joinCode, data.joinCode));
  if (!trip) {
    throw new AppError(404, "Invalid join code");
  }
  if (trip.status === "completed") {
    throw new AppError(409, "This trip has ended. You cannot join it.");
  }
  const alreadyJoined = await findUnitByTripAndDriver(trip.id, userId);
  if (alreadyJoined) {
    throw new AppError(409, "You have already joined this trip");
  }
  if (trip.status === "active") {
    const active = await findActiveTripForDriver(userId);
    if (active) {
      throw new AppError(
        409,
        "You already have an active trip. Complete it before joining another.",
      );
    }
  }
  const [vehicle] = await db
    .insert(vehicles)
    .values({ tripId: trip.id, driverId: userId, type: data.type })
    .returning();

  return {
    trip: toTripResponse(trip),
    vehicle: toVehicleResponse(vehicle),
  };
};

//? List trips for user
export const getTripsForUser = async (userId: number) => {
  const rows = await db
    .select({ trip: trips, hostName: users.username })
    .from(trips)
    .innerJoin(vehicles, eq(vehicles.tripId, trips.id))
    .innerJoin(users, eq(trips.createdBy, users.id))
    .where(eq(vehicles.driverId, userId));
  return rows.map((row) => ({
    ...toTripResponse(row.trip),
    hostName: row.hostName,
  }));
};

//? Find trip by id
export const getTripById = async (tripId: number, userId: number) => {
  const trip = await findTripById(tripId);
  if (!trip) {
    throw new AppError(404, "Trip not found");
  }
  const membership = await findUnitByTripAndDriver(tripId, userId);

  if (!membership) {
    throw new AppError(404, "Trip not found");
  }
  const members = await db
    .select({
      vehicleId: vehicles.id,
      type: vehicles.type,
      driverId: vehicles.driverId,
      driverName: users.username,
    })
    .from(vehicles)
    .innerJoin(users, eq(vehicles.driverId, users.id))
    .where(eq(vehicles.tripId, tripId));
  return { ...toTripResponse(trip), members };
};

//? Update trip
export const updateTrip = async (
  tripId: number,
  userId: number,
  data: UpdateTripInput,
) => {
  const trip = await findTripById(tripId);
  if (!trip) {
    throw new AppError(404, "Trip not found");
  }
  const membership = await findUnitByTripAndDriver(tripId, userId);
  const isCreator = trip.createdBy === userId;
  if (!isCreator && !membership) {
    throw new AppError(404, "Trip not found");
  }

  if (data.status === "completed") {
    if (trip.status !== "active") {
      throw new AppError(409, "Only an active trip can be completed.");
    }
  } else {
    if (!isCreator) {
      throw new AppError(403, "Only the trip creator can update this trip.");
    }
    if (data.status === "active" && trip.status === "completed") {
      throw new AppError(409, "Completed trips cannot be restarted.");
    }
    if (data.status === "active") {
      const active = await findActiveTripForDriver(userId);
      if (active && active.id !== tripId) {
        throw new AppError(
          409,
          "You already have an active trip. Complete it before starting another.",
        );
      }
      const drivers = await findDriversByTrip(tripId);
      for (const driver of drivers) {
        const busy = await findActiveTripForDriver(driver.driverId);
        if (busy && busy.id !== tripId) {
          throw new AppError(
            409,
            `${driver.username} already has an active trip. Everyone must be free before starting.`,
          );
        }
      }
    }
  }

  const [updated] = await db
    .update(trips)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(trips.id, tripId))
    .returning();
  return toTripResponse(updated);
};

//? Delete trip
//! Note: Only trip creater can delete
export const deleteTrip = async (tripId: number, userId: number) => {
  const trip = await findTripById(tripId);
  if (!trip || trip.createdBy !== userId) {
    throw new AppError(404, "Trip not found");
  }
  if (trip.status === "active") {
    throw new AppError(
      409,
      "Active trips cannot be deleted. Complete the trip first.",
    );
  }
  await db.delete(trips).where(eq(trips.id, tripId));
};
