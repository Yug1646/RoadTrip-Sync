//? React & React Native
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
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
import { socket } from "@/services/socket";
import { getTripById, getTripVehicles } from "@/services/trips";
import { geocodeAddress, getRoutePolyline } from "@/services/ola";
import { useAuth } from "@/contexts/AuthContext";

//? Types
import type { TripResponse } from "@/types/trip";
import type { VehicleResponse } from "@/types/vehicles";

//? Live Ola Maps map — the Web SDK in one HTML page, hosted in a WebView.
//? Center comes from the user's GPS (fetched before the WebView mounts).
//? NOTE: Ola follows MapLibre's [longitude, latitude] center order!
const buildMapHtml = (center: [number, number], apiKey: string) => `
<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
    <style>
      html, body, #map { width: 100%; height: 100%; margin: 0; background: #e8eef5; }
    </style>
    <script src="https://www.unpkg.com/olamaps-web-sdk@latest/dist/olamaps-web-sdk.umd.js"></script>
  </head>
  <body>
    <div id="map"></div>
    <script>
      function sendLog(level, msg) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: "log", level, msg }));
        }
      }
      window.onerror = function (msg, src, line, col) {
        sendLog("error", msg + " @ " + line + ":" + col);
      };
      window.addEventListener("unhandledrejection", function (e) {
        sendLog("error", "Promise: " + ((e.reason && e.reason.message) || e.reason));
      });

      var myMap = null;
      var markers = {};
      var pending = [];
      var DOT_COLORS = ["#e8590c", "#0e7490", "#7c3aed", "#16a34a", "#d6336c"];

      function fitConvoy() {
        var ids = Object.keys(markers);
        if (!ids.length || !myMap) return;
        if (ids.length === 1) {
          myMap.jumpTo({
            center: markers[ids[0]].marker.getLngLat().toArray(),
            zoom: 14,
          });
          return;
        }
        var lats = [];
        var lngs = [];
        ids.forEach(function (id) {
          var p = markers[id].marker.getLngLat();
          lats.push(p.lat);
          lngs.push(p.lng);
        });
        myMap.fitBounds(
          [
            [Math.min.apply(null, lngs), Math.min.apply(null, lats)],
            [Math.max.apply(null, lngs), Math.max.apply(null, lats)],
          ],
          { padding: 60, maxZoom: 15, duration: 600 },
        );
      }

      function upsertMarker(userId, lat, lng, name) {
        if (!myMap) return;
        var id = "u" + userId;
        var pos = [lng, lat];
        var existing = markers[id];
        if (existing) {
          existing.marker.setLngLat(pos);
          if (name && existing.name !== name) {
            existing.name = name;
            existing.label.textContent = name;
          }
        } else {
          var wrap = document.createElement("div");
          wrap.style.cssText =
            "display:flex;flex-direction:column;align-items:center;gap:2px;";
          var label = document.createElement("div");
          label.style.cssText =
            "background:#0F2942;color:#ffffff;padding:2px 8px;border-radius:999px;font:600 10px 'Plus Jakarta Sans',sans-serif;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.35);";
          label.textContent = name || "User " + userId;
          var dot = document.createElement("div");
          var color = DOT_COLORS[userId % DOT_COLORS.length];
          dot.style.cssText =
            "width:16px;height:16px;border-radius:50%;background:" +
            color +
            ";border:2px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.4);";
          wrap.appendChild(label);
          wrap.appendChild(dot);
          markers[id] = {
            marker: new OlaMaps.Marker({ element: wrap, anchor: "bottom" })
              .setLngLat(pos)
              .addTo(myMap),
            label: label,
            name: label.textContent,
          };
        }
        fitConvoy();
      }

      //? Defined immediately — early calls queue until the map is ready
      window.updateConvoyMarker = function (userId, lat, lng, name) {
        if (!myMap) {
          pending.push([userId, lat, lng, name]);
          return;
        }
        upsertMarker(userId, lat, lng, name);
      };
      window.fitConvoy = fitConvoy;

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
          } while (b >= 31);
          lat += result & 1 ? ~(result >> 1) : result >> 1;
          result = 0;
          shift = 0;
          do {
            b = str.charCodeAt(index++) - 63;
            result |= (b & 31) << shift;
            shift += 5;
          } while (b >= 31);
          lng += result & 1 ? ~(result >> 1) : result >> 1;
          coords.push([lng / 1e5, lat / 1e5]);
        }
        return coords;
      }

      var queuedRoute = null;
      function drawRouteNow(encoded) {
        if (!myMap) return;
        if (myMap.getLayer("route-line")) myMap.removeLayer("route-line");
        if (myMap.getLayer("route-casing")) myMap.removeLayer("route-casing");
        if (myMap.getSource("route")) myMap.removeSource("route");
        myMap.addSource("route", {
          type: "geojson",
          data: {
            type: "Feature",
            geometry: {
              type: "LineString",
              coordinates: decodePolyline(encoded),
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
        fitConvoy();
      }
      window.drawRoute = function (encoded) {
        if (!myMap) {
          queuedRoute = encoded;
          return;
        }
        drawRouteNow(encoded);
      };

      function onMessage(event) {
        try {
          var data = JSON.parse(event.data);
          if (data && data.type === "location") {
            window.updateConvoyMarker(data.userId, data.lat, data.lng, data.name);
          }
        } catch (err) {}
      }
      document.addEventListener("message", onMessage);
      window.addEventListener("message", onMessage);

      (async () => {
        try {
          const apiKey = ${JSON.stringify(apiKey)};
          if (!apiKey) throw new Error("Missing EXPO_PUBLIC_OLA_MAPS_KEY");
          if (typeof OlaMaps === "undefined") throw new Error("OlaMaps SDK failed to load");

          const olaMaps = new OlaMaps({ apiKey });
          myMap = await olaMaps.init({
            style:
              "https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json",
            container: "map",
            center: [${center[0]}, ${center[1]}],
            zoom: 14,
          });
          sendLog("info", "OlaMaps initialized");
          pending.forEach(function (p) { upsertMarker(p[0], p[1], p[2], p[3]); });
          pending = [];
          if (queuedRoute) {
            drawRouteNow(queuedRoute);
            queuedRoute = null;
          }
        } catch (err) {
          sendLog("error", "Init failed: " + ((err && err.message) || String(err)));
        }
      })();
    </script>
  </body>
</html>
`;

type PositionTick = { lat: number; lng: number; at: number };
const LIVE_WINDOW_MS = 30000;

export default function LiveMapScreen() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  const webViewRef = useRef<ComponentRef<typeof WebView>>(null);
  const queued = useRef<
    Array<{ userId: number; lat: number; lng: number; name?: string }>
  >([]);
  const membersRef = useRef<VehicleResponse[]>([]);
  const routeLoaded = useRef(false);
  const [webReady, setWebReady] = useState(false);
  const [routeFailed, setRouteFailed] = useState(false);
  const [initialCenter, setInitialCenter] = useState<
    [number, number] | null
  >(null);
  const [trip, setTrip] = useState<TripResponse | null>(null);
  const [members, setMembers] = useState<VehicleResponse[]>([]);
  const [livePositions, setLivePositions] = useState<
    Record<number, PositionTick>
  >({});
  const { user } = useAuth();

  //? Trip + roster — feed the header, marker labels and the group card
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
      } catch (error) {
        console.log(
          "MAP DATA FAILED:",
          error instanceof Error ? error.message : error,
        );
      }
    })();
  }, [tripId]);

  //? Open centered on the viewer's real position — never hangs: if the GPS
  //? fix takes >8s, the map opens on the fallback center and self-corrects
  useEffect(() => {
    const fallbackTimer = setTimeout(() => {
      setInitialCenter((prev) => prev ?? [77.23, 28.61]);
    }, 8000);
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          setInitialCenter([77.23, 28.61]); // fallback
          return;
        }
        const { coords } = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        setInitialCenter([coords.longitude, coords.latitude]);
      } catch {
        setInitialCenter([77.23, 28.61]);
      } finally {
        clearTimeout(fallbackTimer);
      }
    })();
  }, []);

  const injectLocation = (data: {
    userId: number;
    lat: number;
    lng: number;
    name?: string;
  }) => {
    const name = data.name ? JSON.stringify(data.name) : '""';
    webViewRef.current?.injectJavaScript(
      `window.updateConvoyMarker(${data.userId}, ${data.lat}, ${data.lng}, ${name}); true;`,
    );
  };

  //? Positions received while the page loads are buffered, then flushed
  //? the moment it is ready — nothing is lost, no waiting for the next tick
  const flushQueued = () => {
    if (webReady) return;
    setWebReady(true);
    queued.current.forEach((item) => injectLocation(item));
    queued.current = [];
    //? Seed the user's own dot instantly at the map's opening position
    if (user?.userId && initialCenter) {
      const ownName = membersRef.current.find(
        (m) => m.driverId === user.userId,
      )?.username;
      injectLocation({
        userId: user.userId,
        lat: initialCenter[1],
        lng: initialCenter[0],
        name: ownName,
      });
    }
    //? Draw the road route between start and destination
    if (trip && !routeFailed) {
      loadRoute(trip);
    }
  };

  //? Geocode start + end names, fetch the road route, draw it on the map
  const loadRoute = async (tripData: TripResponse) => {
    if (routeLoaded.current) return;
    routeLoaded.current = true;
    try {
      const start = await geocodeAddress(tripData.startLocation);
      const end = await geocodeAddress(tripData.endLocation);
      if (!start || !end) {
        console.log("ROUTE: could not resolve start/end coordinates");
        setRouteFailed(true);
        return;
      }
      const polyline = await getRoutePolyline(start, end);
      if (!polyline) {
        console.log("ROUTE: directions API returned no polyline");
        setRouteFailed(true);
        return;
      }
      webViewRef.current?.injectJavaScript(
        `window.drawRoute(${JSON.stringify(polyline)}); true;`,
      );
    } catch (error) {
      console.log(
        "ROUTE LOAD FAILED:",
        error instanceof Error ? error.message : error,
      );
      setRouteFailed(true);
    }
  };

  //? If trip data arrives after the webview is ready, load the route then
  useEffect(() => {
    if (webReady && trip) {
      loadRoute(trip);
    }
  }, [trip, loadRoute, webReady]);

  const queueLocation = (data: {
    userId: number;
    lat: number;
    lng: number;
    name?: string;
  }) => {
    if (!webReady) {
      queued.current.push(data);
      return;
    }
    injectLocation(data);
  };

  //? Trip-scoped socket positions -> dots + live roster
  useEffect(() => {
    const numericTripId = Number(tripId);
    const handleLocation = (data: {
      tripId?: number;
      userId: number;
      lat: number;
      lng: number;
    }) => {
      if (numericTripId && data.tripId && data.tripId !== numericTripId) {
        return;
      }
      setLivePositions((prev) => ({
        ...prev,
        [data.userId]: { lat: data.lat, lng: data.lng, at: Date.now() },
      }));
      const name = membersRef.current.find(
        (m) => m.driverId === data.userId,
      )?.username;
      queueLocation({
        userId: data.userId,
        lat: data.lat,
        lng: data.lng,
        name,
      });
    };
    socket.on("location:update", handleLocation);
    return () => {
      socket.off("location:update", handleLocation);
    };
  }, [tripId]);

  const handleRecenter = () => {
    webViewRef.current?.injectJavaScript("window.fitConvoy(); true;");
  };

  const now = Date.now();
  const activeTrip = trip?.status === "active";
  const liveCount = members.filter((member) => {
    const tick = livePositions[member.driverId];
    return tick && now - tick.at < LIVE_WINDOW_MS;
  }).length;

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
              style={[styles.statusBadge, activeTrip && styles.statusBadgeOn]}
            >
              <View
                style={[styles.statusDot, activeTrip && styles.statusDotOn]}
              />
              <Text style={[styles.statusText, activeTrip && styles.statusTextOn]}>
                {trip.status === "active" ? "ACTIVE" : trip.status.toUpperCase()}
              </Text>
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
                ),
              }}
              style={styles.mapWeb}
              onLoadEnd={flushQueued}
              onMessage={(event) => {
                try {
                  const data = JSON.parse(event.nativeEvent.data);
                  if (data.type === "log") {
                    console.log(`[OLA:${data.level}] ${data.msg}`);
                  }
                } catch {}
              }}
            />
          ) : (
            <View style={styles.locating}>
              <ActivityIndicator color={colors.tertiary} />
              <Text style={styles.locatingText}>Finding your location…</Text>
            </View>
          )}

          <View style={styles.hudTop} pointerEvents="box-none">
            <View style={styles.hudPill}>
              <View style={styles.hudDot} />
              <Text style={styles.hudPillText}>{liveCount} sharing live</Text>
            </View>
            <Pressable style={styles.hudButton} onPress={handleRecenter}>
              <Feather name="crosshair" size={18} color={colors.primary} />
            </Pressable>
          </View>
        </View>

        <View style={styles.rosterCard}>
          <View style={styles.rosterHeader}>
            <Text style={styles.rosterTitle}>Travel Group</Text>
            <Text style={styles.rosterMeta}>
              {liveCount} of {members.length} sharing
            </Text>
          </View>
          {members.map((member) => {
            const tick = livePositions[member.driverId];
            const isLive = tick && now - tick.at < LIVE_WINDOW_MS;
            return (
              <View key={member.vehicleId} style={styles.memberRow}>
                <View style={styles.memberAvatar}>
                  <Text style={styles.memberAvatarText}>
                    {member.username.charAt(0)}
                  </Text>
                </View>
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName} numberOfLines={1}>
                    {member.username}
                  </Text>
                  <Text style={styles.memberMeta}>{member.type}</Text>
                </View>
                <View style={[styles.livePill, !isLive && styles.livePillOff]}>
                  <View style={[styles.liveDot, !isLive && styles.liveDotOff]} />
                  <Text style={[styles.liveText, !isLive && styles.liveTextOff]}>
                    {isLive ? "Live" : "Offline"}
                  </Text>
                </View>
              </View>
            );
          })}
          {members.length === 0 && (
            <Text style={styles.rosterEmpty}>Loading convoy…</Text>
          )}
        </View>

        <View style={styles.telemetryGrid}>
          <View style={styles.telemetryCell}>
            <Text style={styles.telemetryLabel}>MEMBERS</Text>
            <Text style={styles.telemetryValue}>{members.length}</Text>
            <Text style={styles.telemetrySub}>In convoy</Text>
          </View>
          <View style={styles.telemetryCell}>
            <Text style={styles.telemetryLabel}>SHARING</Text>
            <Text style={[styles.telemetryValue, styles.telemetryValueLive]}>
              {liveCount}
            </Text>
            <Text style={styles.telemetrySub}>Live now</Text>
          </View>
          <View style={styles.telemetryCell}>
            <Text style={styles.telemetryLabel}>STATUS</Text>
            <Text style={styles.telemetryValue}>
              {trip ? (activeTrip ? "ON ROAD" : trip.status.toUpperCase()) : "—"}
            </Text>
            <Text style={styles.telemetrySub}>
              {activeTrip ? "Trip running" : "Trip idle"}
            </Text>
          </View>
        </View>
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
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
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
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: borderRadius.full,
    backgroundColor: colors.neutral.placeholder,
  },
  statusDotOn: {
    backgroundColor: colors.secondary,
  },
  statusText: {
    fontSize: 10,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.body,
  },
  statusTextOn: {
    color: colors.secondary,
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
  hudTop: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.sm,
    right: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  hudPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.neutral.card,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.neutral.border,
  },
  hudDot: {
    width: 8,
    height: 8,
    borderRadius: borderRadius.full,
    backgroundColor: colors.secondary,
  },
  hudPillText: {
    fontSize: typography.size.xs,
    fontFamily: typography.fontFamily.semibold,
    color: colors.primary,
  },
  hudButton: {
    width: 38,
    height: 38,
    borderRadius: borderRadius.full,
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    alignItems: "center",
    justifyContent: "center",
  },
  rosterCard: {
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  rosterHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rosterTitle: {
    fontSize: typography.size.md,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
  rosterMeta: {
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
  },
  memberAvatar: {
    width: 38,
    height: 38,
    borderRadius: borderRadius.full,
    backgroundColor: colors.tertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  memberAvatarText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.white,
  },
  memberInfo: {
    flex: 1,
    gap: 1,
  },
  memberName: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.semibold,
    color: colors.primary,
  },
  memberMeta: {
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.secondaryLight,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: borderRadius.full,
    backgroundColor: colors.secondary,
  },
  liveText: {
    fontSize: 10,
    fontFamily: typography.fontFamily.bold,
    color: colors.secondary,
  },
  livePillOff: {
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
  },
  liveDotOff: {
    backgroundColor: colors.neutral.placeholder,
  },
  liveTextOff: {
    color: colors.neutral.placeholder,
  },
  rosterEmpty: {
    fontSize: typography.size.sm,
    color: colors.neutral.body,
    textAlign: "center",
    paddingVertical: spacing.sm,
  },
  telemetryGrid: {
    flexDirection: "row",
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.lg,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  telemetryCell: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  telemetryLabel: {
    fontSize: 10,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.body,
  },
  telemetryValue: {
    fontSize: typography.size.md,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
  telemetryValueLive: {
    color: colors.secondary,
  },
  telemetrySub: {
    fontSize: 10,
    color: colors.neutral.body,
    textAlign: "center",
  },
});
