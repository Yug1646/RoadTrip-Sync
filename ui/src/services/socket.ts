import { AppState } from "react-native";
import { io } from "socket.io-client";
import { getToken } from "./token";

const SOCKET_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8080";

export const socket = io(SOCKET_URL, {
  autoConnect: false,
  transports: ["websocket"], //? skip the polling -> websocket upgrade delay
});

let joinedTripId: string | null = null;

export function joinTrip(tripId: string) {
  joinedTripId = tripId;
  console.log("[SOCKET] joinTrip", tripId, "connected =", socket.connected);
  if (socket.connected) {
    socket.emit("trip:join", { tripId });
  }
  //? if not connected yet, the "connect" handler below does the join
}

//? Registered ONCE, not inside connectSocket()
socket.on("connect", () => {
  console.log("SOCKET CONNECTED:", socket.id);
  if (joinedTripId) {
    socket.emit("trip:join", { tripId: joinedTripId });
    console.log("Rejoined trip room:", joinedTripId);
  }
});
socket.on("disconnect", (reason) => {
  console.log("SOCKET DISCONNECTED:", reason);
});
socket.on("connect_error", (err) => {
  console.log("SOCKET CONNECT ERROR:", err.message);
});

//? Reconnect immediately when the app comes back to the foreground
let wantConnected = false;
AppState.addEventListener("change", (state) => {
  if (state === "active" && wantConnected && !socket.connected) {
    socket.connect();
  }
});

export function connectSocket() {
  wantConnected = true;
  socket.auth = (cb) => cb({ token: getToken() });
  if (!socket.connected) socket.connect();
}

export function disconnectSocket() {
  wantConnected = false;
  joinedTripId = null;
  socket.disconnect();
}