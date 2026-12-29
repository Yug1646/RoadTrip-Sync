//? App-level GPS tracker — shares the driver's position while a trip
//? is active, on any screen. Module-level singleton: survives
//? navigation (same pattern as the socket service).
import * as Location from "expo-location";
import { socket } from "./socket";

export type TrackingState =
  | "idle"
  | "starting"
  | "sharing"
  | "denied"
  | "error";

let watcher: Location.LocationSubscription | null = null;
let activeTripId: string | null = null;
let lastTickAt: number | null = null;
let lastFix: { lat: number; lng: number } | null = null;
let heartbeat: ReturnType<typeof setInterval> | null = null;
let listener: ((state: TrackingState) => void) | null = null;

function setState(state: TrackingState) {
  listener?.(state);
}

//? Age of the last GPS fix (ms) — lets the UI show whether the watcher
//? is still ticking without needing console logs
export function getLastTickAt(): number | null {
  return lastTickAt;
}

//? Re-send the last known position. On iOS the watcher only fires after
//? ~10 m of movement, so a stationary sender must repeat itself or
//? newly-joined viewers see nobody
function emitLastFix() {
  if (!lastFix || !activeTripId) return;
  socket.emit("location:update", { tripId: activeTripId, ...lastFix });
}

function attachSyncListeners() {
  detachSyncListeners(); // never double-register
  socket.on("member:joined", emitLastFix); // a viewer just joined: show them where I am
  socket.on("connect", emitLastFix); // I reconnected: refresh everyone
  heartbeat = setInterval(emitLastFix, 5000); // stationary keep-alive
}

function detachSyncListeners() {
  socket.off("member:joined", emitLastFix);
  socket.off("connect", emitLastFix);
  if (heartbeat) clearInterval(heartbeat);
  heartbeat = null;
}

//? UI surfaces (status rows) subscribe to the tracking state
export function onTrackingStateChange(
  callback: (state: TrackingState) => void,
): () => void {
  listener = callback;
  return () => {
    listener = null;
  };
}

//? Start sharing position for an active trip (safe to call twice)
export async function startTracking(tripId: string): Promise<void> {
  if (watcher) {
    //? Already tracking this trip — just sync subscribers with reality
    if (activeTripId === tripId) {
      setState("sharing");
      return;
    }
    stopTracking(); // stale tracker for another trip — restart cleanly
  }
  activeTripId = tripId;
  try {
    //? State must never sit silently on "idle" — every step reports
    setState("starting");
    //? Check before requesting: the map's centering effect asks for
    //? permission too, and overlapping requests can reject on iOS.
    //? A get-check never touches the request queue.
    let { status } = await Location.getForegroundPermissionsAsync();
    if (status !== "granted") {
      const request = await Location.requestForegroundPermissionsAsync();
      status = request.status;
    }
    if (status !== "granted") {
      setState("denied");
      activeTripId = null;
      return;
    }
    watcher = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 4000, // Android only — iOS uses distanceInterval
        distanceInterval: 10,
      },
      (position) => {
        lastTickAt = Date.now();
        lastFix = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        console.log(
          "TRACKING tick →",
          lastFix.lat.toFixed(5),
          lastFix.lng.toFixed(5),
          socket.connected ? "(socket live)" : "(socket OFFLINE)",
        );
        emitLastFix();
      },
    );
    attachSyncListeners();
    setState("sharing");
    console.log("TRACKING ACTIVE for trip", tripId);
  } catch (error) {
    console.log(
      "TRACKING START FAILED:",
      error instanceof Error ? error.message : error,
    );
    watcher = null;
    activeTripId = null;
    setState("error");
  }
}

export function stopTracking(): void {
  watcher?.remove();
  watcher = null;
  detachSyncListeners();
  activeTripId = null;
  lastFix = null;
  lastTickAt = null;
  setState("idle");
}
