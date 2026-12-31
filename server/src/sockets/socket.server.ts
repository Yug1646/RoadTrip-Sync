import * as tripService from "../modules/trips/trip.service.js";
import * as locationService from "../modules/locations/location.service.js";
import * as notifications from "../modules/notifications/notifications.service.js";
import { Server } from "socket.io";
import { verifyToken } from "../utils/jwt.js";
import type { Server as HttpServer } from "node:http";

let io: Server;

//? Arrival geofence: announce each member once per trip while it's active.
//? In-memory — a server restart may re-announce one arrival at most.
const announcedArrivals = new Set<string>();
const ARRIVAL_RADIUS_M = 200;

//? Great-circle distance in meters
function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

//? Room names are plain strings: joining and broadcasting must use the exact same one
const tripRoom = (tripId: number) => `trip:${tripId}`;

export function initSocketServer(httpServer: HttpServer) {
  io = new Server(httpServer, {
    cors: { origin: "*" },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    try {
      socket.data.userId = verifyToken(token).userId;
      next();
    } catch (error) {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    console.log("Client Connected: ", socket.id);

    socket.on("disconnect", (reason) => {
      console.log("Client Disconnected: ", reason);
    });

    socket.on("trip:join", async ({ tripId }) => {
      const numericTripId = Number(tripId);

      try {
        await tripService.getTripById(numericTripId, socket.data.userId);
      } catch {
        console.log(
          `[socket] ${socket.id} REJECTED from trip:${numericTripId} (not a member)`,
        );

        socket.emit("trip:error", {
          message: "You are not a member of this trip",
        });
        return;
      }

      const room = tripRoom(numericTripId);

      socket.join(room);
      socket.data.tripId = numericTripId;

      console.log(`[socket] User ${socket.data.userId} joined ${room}`);

      socket.to(room).emit("member:joined", {
        userId: socket.data.userId,
      });
    });

    socket.on("location:update", async ({ tripId, lat, lng }) => {
      const numericTripId = Number(tripId);
      let trip;
      try {
        trip = await tripService.getTripById(numericTripId, socket.data.userId);
      } catch {
        return;
      }
      console.log(
        `[socket] location:update user=${socket.data.userId} trip=${numericTripId} ${lat},${lng}`,
      );
      locationService
        .upsertVehicleLocation(numericTripId, socket.data.userId, {
          latitude: lat,
          longitude: lng,
        })
        .catch((err) =>
          console.log(
            "[socket] location persist skipped:",
            err instanceof Error ? err.message : err,
          ),
        );
      //? io.to (not socket.to) — the sender's own map needs its dot too
      io.to(tripRoom(numericTripId)).emit("location:update", {
        tripId: numericTripId,
        userId: socket.data.userId,
        lat,
        lng,
      });
      //? Arrival geofence — destination circle. The rider's app must be
      //? open (foreground tracking); other members get the alert even if
      //? their app is closed, via push.
      if (
        trip.status === "active" &&
        trip.endLat != null &&
        trip.endLng != null &&
        haversineMeters(lat, lng, trip.endLat, trip.endLng) <= ARRIVAL_RADIUS_M
      ) {
        const key = `${numericTripId}:${socket.data.userId}`;
        if (!announcedArrivals.has(key)) {
          announcedArrivals.add(key);
          try {
            const arriverName = await notifications.getUsernameById(
              socket.data.userId,
            );
            io.to(tripRoom(numericTripId)).emit("trip:arrival", {
              tripId: numericTripId,
              userId: socket.data.userId,
              username: arriverName,
            });
            notifications
              .notifyTripArrival(
                numericTripId,
                trip.name,
                socket.data.userId,
                arriverName,
              )
              .catch((err) =>
                console.log(
                  "[socket] arrival push failed:",
                  err instanceof Error ? err.message : err,
                ),
              );
            console.log(
              `[socket] ARRIVAL user=${socket.data.userId} trip=${numericTripId}`,
            );
          } catch (err) {
            console.log(
              "[socket] arrival announce failed:",
              err instanceof Error ? err.message : err,
            );
          }
        }
      }
    });
  });
}

export function getIO() {
  if (!io) throw new Error("Socket.IO not initialized");
  return io;
}
