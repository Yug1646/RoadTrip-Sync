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
import { getTripById } from "@/services/trips";
import { geocodeAddress, getRoute } from "@/services/ola";

//? Types
import type { TripResponse } from "@/types/trip";

//? Live route view — draws the real road route between the trip's start
//? and destination. Uses the trip's stored coordinates when present;
//? falls back to geocoding the location names for older trips.
//? The page signals readiness via postMessage — React Native (re)injects
//? the route on every ready signal, so WebView reloads self-heal.

const DELHI_FALLBACK: [number, number] = [77.23, 28.61];

const buildMapHtml = (center: [number, number], apiKey: string) => `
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
        endpointMarkers.push(
          makeEndpoint(routeCoords[0], "#16a34a", "START"),
        );
        endpointMarkers.push(
          makeEndpoint(
            routeCoords[routeCoords.length - 1],
            "#fe6a34",
            "END",
          ),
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
        setTrip(await getTripById(tripId));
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

  const handlePageMessage = (event: { nativeEvent: { data: string } }) => {
    try {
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
