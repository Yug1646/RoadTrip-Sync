//? React & React Native
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

//? Expo
import { useLocalSearchParams } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import * as Location from "expo-location";
import WebView from "react-native-webview";

//? Components & Styles
import {
  borderRadius,
  colors,
  spacing,
  typography,
} from "@/constants/theme";
import AppHeader from "@/components/ui/AppHeader";

//? Services
import { getTripById, getTripVehicles } from "@/services/trips";
import { geocodeAddress, getRoute } from "@/services/ola";
import { socket, joinTrip } from "@/services/socket";
import {
  getLastTickAt,
  onTrackingStateChange,
  startTracking,
  stopTracking,
  type TrackingState,
} from "@/services/locationTracker";

//? Types
import type { TripResponse } from "@/types/trip";
import type { VehicleResponse } from "@/types/vehicles";
import { useAuth } from "@/contexts/AuthContext";

//? Live route view — draws the real road route between the trip's start
//? and destination. Uses the trip's stored coordinates when present;
//? falls back to geocoding the location names for older trips.
//? The page signals readiness via postMessage — React Native (re)injects
//? the route on every ready signal, so WebView reloads self-heal.

const DELHI_FALLBACK: [number, number] = [77.23, 28.61];

const buildMapHtml = (
  center: [number, number],
  apiKey: string,
  selfUserId: string,
) => `
<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
    <link
      href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL@24,400,0,0"
      rel="stylesheet"
    />
    <style>
      html, body, #map { width: 100%; height: 100%; margin: 0; background: #e8eef5; }
      .ms { font-family: "Material Symbols Outlined"; }
      .maplibregl-marker svg, .olamaps-marker svg {
        max-width: 22px;
        max-height: 28px;
      }
    </style>
    <script src="https://www.unpkg.com/olamaps-web-sdk@latest/dist/olamaps-web-sdk.umd.js"></script>
  </head>
  <body>
    <div id="map"></div>
    <script>
      function post(type, message) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: type, message: message }));
        }
      }
      window.onerror = function (msg) { post("error", String(msg)); };

      var myMap = null;
      var routeCoords = [];
      //? The viewer's own userId — their badge gets the "You" treatment
      var SELF_USER_ID = ${JSON.stringify(selfUserId)};

      //? Frame the route; without one, fall back to the opening center
      function fitRoute() {
        if (!myMap) return;
        if (routeCoords.length >= 2) {
          var lats = [];
          var lngs = [];
          routeCoords.forEach(function (c) { lats.push(c[1]); lngs.push(c[0]); });
          myMap.fitBounds(
            [
              [Math.min.apply(null, lngs), Math.min.apply(null, lats)],
              [Math.max.apply(null, lngs), Math.max.apply(null, lats)],
            ],
            { padding: 40, duration: 600 },
          );
          return;
        }
        myMap.jumpTo({ center: [${center[0]}, ${center[1]}], zoom: 13 });
      }
      window.fitRoute = fitRoute;
      window.recenter = fitRoute;

      //? Google-encoded polyline -> GeoJSON [lng, lat] coordinates
      function decodePolyline(str) {
        var coords = [];
        var index = 0;
        var lat = 0;
        var lng = 0;
        while (index < str.length) {
          var result = 0;
          var shift = 0;
          var b;
          do {
            b = str.charCodeAt(index++) - 63;
            result |= (b & 31) << shift;
            shift += 5;
          } while (b >= 32);
          lat += result & 1 ? ~(result >> 1) : result >> 1;
          result = 0;
          shift = 0;
          do {
            b = str.charCodeAt(index++) - 63;
            result |= (b & 31) << shift;
            shift += 5;
          } while (b >= 32);
          lng += result & 1 ? ~(result >> 1) : result >> 1;
          coords.push([lng / 1e5, lat / 1e5]);
        }
        return coords;
      }

      //? Convoy member badges — one vehicle marker per user
      var memberMarkers = {};
      var pendingPositions = {}; //? updates that arrived before the map loaded
      var DOT_COLORS = ["#fe6a34", "#16a34a", "#2563eb", "#9333ea", "#dc2626", "#0891b2"];
      //? Inline SVG icons — icon-font ligatures never render in the WebView
      var VEHICLE_SVG = {
        car: '<path fill="#ffffff" stroke="none" d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>',
        motorcycle:
          '<circle cx="5.5" cy="17" r="2.7"/><circle cx="18.5" cy="17" r="2.7"/>' +
          '<path d="M5.5 17l3.5-5h4.5"/><path d="M13.5 12l2 5h3"/>' +
          '<path d="M13 9.5l1.5-2.5h2.5"/><path d="M9 12l1.5-2.5"/>',
        public_transport:
          '<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M4 10h16"/>' +
          '<circle cx="8" cy="19.5" r="1.5" fill="#ffffff" stroke="none"/>' +
          '<circle cx="16" cy="19.5" r="1.5" fill="#ffffff" stroke="none"/>',
        walk:
          '<circle cx="13" cy="4.5" r="2" fill="#ffffff" stroke="none"/>' +
          '<path d="M13 7.5l-.5 5"/><path d="M12.5 12.5l2.5 7"/>' +
          '<path d="M12.5 12.5l-2 4-1 3.5"/><path d="M12.7 8.5l3.3 2.5"/>',
        other:
          '<circle cx="6" cy="12" r="1.6" fill="#ffffff" stroke="none"/>' +
          '<circle cx="12" cy="12" r="1.6" fill="#ffffff" stroke="none"/>' +
          '<circle cx="18" cy="12" r="1.6" fill="#ffffff" stroke="none"/>',
      };
      function badgeSvg(vehicleType, size) {
        var inner = VEHICLE_SVG[vehicleType] || VEHICLE_SVG.other;
        return (
          '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
          inner +
          "</svg>"
        );
      }

      function upsertMemberMarker(userId, lat, lng, name, vehicleType) {
        var id = "u" + userId;
        var isSelf = String(userId) === SELF_USER_ID;
        if (!myMap) {
          //? Map not ready yet — remember the latest position, draw on load
          pendingPositions[id] = { userId: userId, lat: lat, lng: lng, name: name, vehicleType: vehicleType };
          return;
        }
        var existing = memberMarkers[id];
        if (existing) {
          existing.marker.setLngLat([lng, lat]);
          if (name && existing.name !== name) {
            existing.name = name;
            existing.label.textContent = name;
          }
          if (vehicleType && existing.vehicleType !== vehicleType) {
            existing.vehicleType = vehicleType;
            existing.icon.innerHTML = badgeSvg(vehicleType, isSelf ? 22 : 17);
          }
          return;
        }
        var circleSize = isSelf ? 34 : 17;
        var iconSize = isSelf ? 22 : 17;
        var color = isSelf ? "#c2410c" : DOT_COLORS[userId % DOT_COLORS.length];
        var pillColor = isSelf ? "#fe6a34" : "#0F2942";
        var pillText = isSelf ? "You" : (name || "User " + userId);

        var wrap = document.createElement("div");
        wrap.style.cssText =
          "display:flex;flex-direction:column;align-items:center;gap:3px;" +
          "z-index:" + (isSelf ? "1000" : "1") + ";";

        var pill = document.createElement("div");
        pill.style.cssText =
          "background:" + pillColor + ";color:#ffffff;padding:3px 10px;" +
          "border-radius:999px;font:700 10px 'Plus Jakarta Sans',sans-serif;" +
          "white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.35);";
        pill.textContent = pillText;

        var circle = document.createElement("div");
        circle.style.cssText =
          "width:" + circleSize + "px;height:" + circleSize + "px;border-radius:50%;" +
          "background:" + color + ";" +
          "box-shadow:0 2px 6px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;";
        circle.innerHTML = badgeSvg(vehicleType, iconSize);

        wrap.appendChild(pill);
        wrap.appendChild(circle);
        memberMarkers[id] = {
          marker: new OlaMaps.Marker({ element: wrap, anchor: "bottom" })
            .setLngLat([lng, lat])
            .addTo(myMap),
          label: pill,
          icon: circle,
          name: name,
          vehicleType: vehicleType,
        };
      }

      //? Draw anything that arrived while the map was still loading
      function flushPendingMarkers() {
        Object.keys(pendingPositions).forEach(function (id) {
          var p = pendingPositions[id];
          upsertMemberMarker(p.userId, p.lat, p.lng, p.name, p.vehicleType);
        });
        pendingPositions = {};
      }

      window.updateConvoyMarker = function (userId, lat, lng, name, vehicleType) {
        upsertMemberMarker(userId, lat, lng, name, vehicleType);
      };

      function drawRouteNow(encoded) {
        routeCoords = decodePolyline(encoded);
        if (!routeCoords.length || !myMap) return;
        if (myMap.getLayer("route-line")) myMap.removeLayer("route-line");
        if (myMap.getLayer("route-casing")) myMap.removeLayer("route-casing");
        if (myMap.getSource("route")) myMap.removeSource("route");
        myMap.addSource("route", {
          type: "geojson",
          data: {
            type: "Feature",
            geometry: {
              type: "LineString",
              coordinates: routeCoords,
            },
          },
        });
        myMap.addLayer({
          id: "route-casing",
          type: "line",
          source: "route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#ffffff",
            "line-width": 8,
            "line-opacity": 0.85,
          },
        });
        myMap.addLayer({
          id: "route-line",
          type: "line",
          source: "route",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": "#fe6a34", "line-width": 5 },
        });
        clearEndpoints();
        addEndpointMarkers();
        fitRoute();
      }

      var endpointMarkers = [];
      function clearEndpoints() {
        endpointMarkers.forEach(function (m) { m.remove(); });
        endpointMarkers = [];
      }
      function makeEndpoint(pos, color, tag) {
        //? Navy label pill floats above the SDK's colored pin
        var pill = document.createElement("div");
        pill.style.cssText =
          "background:#0F2942;color:#ffffff;padding:2px 8px;border-radius:999px;font:700 9px 'Plus Jakarta Sans',sans-serif;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.3);margin-bottom:28px;";
        pill.textContent = tag;
        endpointMarkers.push(
          new OlaMaps.Marker({ element: pill, offset: [0, -34] })
            .setLngLat(pos)
            .addTo(myMap),
        );
        endpointMarkers.push(
          new OlaMaps.Marker({ color: color, scale: 0.7 })
            .setLngLat(pos)
            .addTo(myMap),
        );
      }
      function addEndpointMarkers() {
        //? makeEndpoint pushes its markers itself — call, don't push its return
        makeEndpoint(routeCoords[0], "#16a34a", "START");
        makeEndpoint(
          routeCoords[routeCoords.length - 1],
          "#fe6a34",
          "END",
        );
      }
      window.drawRoute = drawRouteNow;

      (async () => {
        try {
          if (typeof OlaMaps === "undefined") {
            throw new Error("OlaMaps SDK failed to load");
          }
          const OlaCtor = window.OlaMapsSDK
            ? window.OlaMapsSDK.OlaMaps
            : window.OlaMaps;
          if (!OlaCtor) throw new Error("OlaMaps constructor not found");
          const olaMaps = new OlaCtor({ apiKey: ${JSON.stringify(apiKey)} });
          myMap = await olaMaps.init({
            style: "https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json",
            container: "map",
            center: [${center[0]}, ${center[1]}],
            zoom: 13,
          });
          flushPendingMarkers(); //? draw updates that arrived during load
          if (myMap.loaded()) {
            post("ready", "map loaded");
          } else {
            myMap.once("load", function () { post("ready", "map loaded"); });
          }
        } catch (err) {
          post("error", (err && err.message) || String(err));
        }
      })();
    </script>
  </body>
</html>
`;

export default function LiveMapScreen() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  const { user } = useAuth();
  const webViewRef = useRef<ComponentRef<typeof WebView>>(null);
  const [mapReady, setMapReady] = useState(0);
  const [trip, setTrip] = useState<TripResponse | null>(null);
  const [initialCenter, setInitialCenter] = useState<
    [number, number] | null
  >(null);
  const [polyline, setPolyline] = useState<string | null>(null);
  const [routeInfo, setRouteInfo] = useState<{
    distanceMeters: number | null;
    durationSeconds: number | null;
  } | null>(null);
  const [routeFailed, setRouteFailed] = useState(false);
  const [trackingState, setTrackingState] = useState<TrackingState>("idle");
  const [socketLive, setSocketLive] = useState(socket.connected);
  const [receiving, setReceiving] = useState(false);
  const [joinDenied, setJoinDenied] = useState(false);
  const [gpsAge, setGpsAge] = useState<number | null>(null);
  const [members, setMembers] = useState<VehicleResponse[]>([]);
  const membersRef = useRef<VehicleResponse[]>([]);

  //? Keep the GPS-fix age on screen — one screenshot then diagnoses the
  //? whole pipeline (emitter → socket → server → echo)
  useEffect(() => {
    const timer = setInterval(() => {
      const last = getLastTickAt();
      setGpsAge(last === null ? null : Math.round((Date.now() - last) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  //? Live status line — makes "is my position being shared?" visible on screen
  useEffect(() => onTrackingStateChange(setTrackingState), []);

  function formatDuration(seconds: number): string {
    const mins = Math.max(1, Math.round(seconds / 60));
    return mins >= 60
      ? `${Math.floor(mins / 60)} h ${mins % 60} min`
      : `${mins} min`;
  }

  //? Trip data — name for the header, names + coordinates for the route
  useEffect(() => {
    if (!tripId) return;
    (async () => {
      try {
        const [tripData, roster] = await Promise.all([
          getTripById(tripId),
          getTripVehicles(tripId),
        ]);
        setTrip(tripData);
        setMembers(roster);
        membersRef.current = roster;
        //? The emitter must not depend on the lobby — a reload straight into
        //? this screen still has to broadcast position for dots to move
        if (tripData.status === "active") {
          startTracking(tripId);
        } else {
          stopTracking();
        }
      } catch (error) {
        console.log(
          "TRIP FETCH FAILED:",
          error instanceof Error ? error.message : error,
        );
      }
    })();
  }, [tripId]);

  //? Center the map on the user's real position before the page builds
  useEffect(() => {
    const fallbackTimer = setTimeout(() => {
      setInitialCenter((prev) => prev ?? DELHI_FALLBACK);
    }, 8000);
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          setInitialCenter(DELHI_FALLBACK);
          return;
        }
        const { coords } = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        setInitialCenter([coords.longitude, coords.latitude]);
      } catch {
        setInitialCenter(DELHI_FALLBACK);
      } finally {
        clearTimeout(fallbackTimer);
      }
    })();
  }, []);

  //? Polyline: stored coordinates when present, geocode fallback otherwise
  useEffect(() => {
    if (!trip) return;
    let cancelled = false;
    setRouteFailed(false);
    (async () => {
      try {
        let route: {
          polyline: string;
          distanceMeters: number | null;
          durationSeconds: number | null;
        } | null = null;
        if (
          trip.startLat != null &&
          trip.startLng != null &&
          trip.endLat != null &&
          trip.endLng != null
        ) {
          route = await getRoute(
            { lat: trip.startLat, lng: trip.startLng },
            { lat: trip.endLat, lng: trip.endLng },
          );
        } else {
          const start = await geocodeAddress(trip.startLocation);
          const end = await geocodeAddress(trip.endLocation);
          if (start && end) {
            route = await getRoute(start, end);
          }
        }
        if (cancelled) return;
        console.log(
          `[ROUTE] ${trip.startLocation} -> ${trip.endLocation} | polyline points: ${
            route?.polyline ? route.polyline.length : 0
          } | distance: ${route?.distanceMeters ?? "?"} m | duration: ${
            route?.durationSeconds ?? "?"
          } s`,
        );
        if (!route?.polyline) {
          setRouteFailed(true);
          return;
        }
        setPolyline(route.polyline);
        setRouteInfo({
          distanceMeters: route.distanceMeters,
          durationSeconds: route.durationSeconds,
        });
      } catch (error) {
        if (cancelled) return;
        console.log(
          "ROUTE FAILED:",
          error instanceof Error ? error.message : error,
        );
        setRouteFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [trip]);

  //? (Re)inject the route whenever the page signals ready or a new route
  //? arrives — covers first load, webview reloads and new trips
  useEffect(() => {
    if (!polyline) return;
    webViewRef.current?.injectJavaScript(
      `window.drawRoute(${JSON.stringify(polyline)}); true;`,
    );
  }, [mapReady, polyline]);

  //? Convoy positions -> member badges drawn inside the WebView
  useEffect(() => {
    if (!tripId) return;
    const numericTripId = Number(tripId);
    const handleLocationUpdate = (data: {
      tripId?: number;
      userId: number;
      lat: number;
      lng: number;
    }) => {
      setReceiving(true);
      console.log(
        "[LIVE MAP] location:update received user=" +
          data.userId +
          " " +
          data.lat +
          "," +
          data.lng,
      );
      if (numericTripId && data.tripId && data.tripId !== numericTripId) {
        return;
      }
      const member = membersRef.current.find(
        (m) => m.driverId === data.userId,
      );
      webViewRef.current?.injectJavaScript(
        `window.updateConvoyMarker(${data.userId}, ${data.lat}, ${data.lng}, ${JSON.stringify(member?.username || "")}, ${JSON.stringify(member?.type || "car")}); true;`,
      );
    };
    const handleConnect = () => setSocketLive(true);
    const handleDisconnect = () => setSocketLive(false);
    const handleTripError = () => {
      console.log("[LIVE MAP] trip:join rejected by server");
      setJoinDenied(true);
    };
    //? Join the trip room here too — this screen must receive updates even
    //? when opened directly (reload/deep-link) without visiting the lobby
    setJoinDenied(false);
    joinTrip(tripId);
    socket.on("location:update", handleLocationUpdate);
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("trip:error", handleTripError);
    return () => {
      socket.off("location:update", handleLocationUpdate);
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("trip:error", handleTripError);
    };
  }, [tripId]);

  const handlePageMessage = (event: { nativeEvent: { data: string } }) => {
    try {
      console.log("[WEBVIEW]", event.nativeEvent.data);
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === "ready") {
        setMapReady((n) => n + 1);
      } else if (data.type === "error") {
        console.log("[OLA]", data.message);
        setRouteFailed(true);
      }
    } catch {}
  };

  const handleRecenter = () => {
    webViewRef.current?.injectJavaScript("window.fitRoute(); true;");
  };

  return (
    <SafeAreaView style={styles.screen}>
      <AppHeader title="Live Map" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {trip && (
          <View style={styles.tripHeader}>
            <View style={styles.tripHeaderLeft}>
              <Text style={styles.tripName} numberOfLines={1}>
                {trip.name}
              </Text>
              <View style={styles.routeRow}>
                <Feather name="map-pin" size={12} color={colors.neutral.body} />
                <Text style={styles.routeText} numberOfLines={1}>
                  {trip.startLocation} → {trip.endLocation}
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.statusBadge,
                trip.status === "active" && styles.statusBadgeOn,
              ]}
            >
              <Text style={styles.statusText}>
                {trip.status === "active" ? "ACTIVE" : trip.status.toUpperCase()}
              </Text>
            </View>
          </View>
        )}

        {routeInfo && (
          <View style={styles.routeMetaCard}>
            <View style={styles.routeMetaCell}>
              <View style={styles.routeMetaIconTile}>
                <Feather name="navigation" size={16} color={colors.secondary} />
              </View>
              <View style={styles.routeMetaInfo}>
                <Text style={styles.routeMetaLabel}>DISTANCE</Text>
                <Text style={styles.routeMetaValue}>
                  {routeInfo.distanceMeters != null
                    ? `${(routeInfo.distanceMeters / 1000).toFixed(1)} km`
                    : "—"}
                </Text>
              </View>
            </View>
            <View style={styles.routeMetaDivider} />
            <View style={styles.routeMetaCell}>
              <View style={styles.routeMetaIconTile}>
                <Feather name="clock" size={16} color={colors.secondary} />
              </View>
              <View style={styles.routeMetaInfo}>
                <Text style={styles.routeMetaLabel}>TIME</Text>
                <Text style={styles.routeMetaValue}>
                  {routeInfo.durationSeconds != null
                    ? formatDuration(routeInfo.durationSeconds)
                    : "—"}
                </Text>
              </View>
            </View>
          </View>
        )}

        <View style={styles.mapCard}>
          {initialCenter ? (
            <WebView
              ref={webViewRef}
              source={{
                html: buildMapHtml(
                  initialCenter,
                  process.env.EXPO_PUBLIC_OLA_MAPS_KEY ?? "",
                  String(user?.userId ?? ""),
                ),
              }}
              style={styles.mapWeb}
              onMessage={handlePageMessage}
            />
          ) : (
            <View style={styles.locating}>
              <ActivityIndicator color={colors.tertiary} />
              <Text style={styles.locatingText}>Finding your location…</Text>
            </View>
          )}
        </View>

        {routeFailed && (
          <View style={styles.routeErrorBanner}>
            <Feather name="alert-triangle" size={14} color={colors.secondary} />
            <Text style={styles.routeErrorText}>
              Route could not be drawn for this trip.
            </Text>
          </View>
        )}

        <View style={styles.trackingRow}>
          <Feather
            name="radio"
            size={14}
            color={
              trackingState === "sharing" && !socketLive
                ? colors.secondary
                : trackingState === "sharing" && receiving
                  ? colors.tertiary
                  : colors.neutral.body
            }
          />
          <Text style={styles.trackingText}>
            {trackingState === "sharing"
              ? !socketLive
                ? "Sharing live location — server connection offline"
                : joinDenied
                  ? "Convoy room denied by server — reopen this screen"
                  : receiving
                    ? `Sharing your live location with the convoy · GPS ${gpsAge ?? "—"}s ago`
                    : `Connected — waiting for updates · GPS ${gpsAge ?? "none"}${gpsAge !== null ? "s ago" : ""}`
              : trackingState === "denied"
                ? "Location permission is off — enable it in Settings to share"
                : trackingState === "starting"
                  ? "Connecting to GPS…"
                  : trackingState === "error"
                    ? "Tracking unavailable — reopen this screen to retry"
                    : "Tracking idle — open the trip lobby to start sharing"}
          </Text>
        </View>

        <Pressable style={styles.recenterButton} onPress={handleRecenter}>
          <Feather name="crosshair" size={16} color={colors.primary} />
          <Text style={styles.recenterText}>Re-center Route</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.neutral.background,
    paddingHorizontal: spacing.lg,
  },
  content: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    paddingTop: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  tripHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  tripHeaderLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  tripName: {
    fontSize: typography.size.md,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
  routeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  routeText: {
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
  statusBadge: {
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  statusBadgeOn: {
    backgroundColor: colors.secondaryLight,
    borderColor: colors.secondaryLight,
  },
  statusText: {
    fontSize: 10,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.body,
  },
  routeMetaCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: spacing.md,
  },
  routeMetaCell: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  routeMetaIconTile: {
    width: 34,
    height: 34,
    borderRadius: borderRadius.md,
    backgroundColor: colors.secondaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  routeMetaInfo: {
    gap: 1,
  },
  routeMetaLabel: {
    fontSize: 10,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.body,
  },
  routeMetaValue: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
  routeMetaDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.neutral.border,
  },
  mapCard: {
    height: 420,
    borderRadius: borderRadius.lg,
    overflow: "hidden",
    backgroundColor: colors.tertiaryLight,
  },
  mapWeb: {
    flex: 1,
  },
  locating: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.tertiaryLight,
  },
  locatingText: {
    fontSize: typography.size.sm,
    color: colors.neutral.body,
  },
  routeErrorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.secondaryLight,
    borderRadius: borderRadius.md,
    padding: spacing.md,
  },
  routeErrorText: {
    flex: 1,
    fontSize: typography.size.xs,
    color: colors.secondary,
  },
  trackingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
  },
  trackingText: {
    flex: 1,
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
  recenterButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
  },
  recenterText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.medium,
    color: colors.primary,
  },
});
