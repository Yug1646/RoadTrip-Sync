import * as tripService from "../modules/trips/trip.service.js";
import * as locationService from "../modules/locations/location.service.js";
import { Server } from "socket.io";
import { verifyToken } from "../utils/jwt.js";
import type { Server as HttpServer } from "node:http";

let io: Server;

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
      try {
        await tripService.getTripById(numericTripId, socket.data.userId);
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
    });
  });
}

export function getIO() {
  if (!io) throw new Error("Socket.IO not initialized");
  return io;
}
