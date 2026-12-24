//? React & React Native
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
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
import { useAuth } from "@/contexts/AuthContext";

//? Types

//? Live Ola Maps map — the Web SDK in one HTML page, hosted in a WebView.
//? Center comes from the user's GPS (fetched before the WebView mounts).
//? NOTE: Ola follows MapLibre's [longitude, latitude] center order!
//? The dbg overlay is temporary instrumentation — remove once live tracking
//? is verified on both devices.
const buildMapHtml = (center: [number, number]) => `
<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      html, body, #map { height: 100%; margin: 0; }
    </style>
    <script src="https://www.unpkg.com/olamaps-web-sdk@latest/dist/olamaps-web-sdk.umd.js"></script>
  </head>
  <body>
    <div id="map"></div>
    <div
      id="dbg"
      style="position:fixed;top:4px;left:4px;background:#fff;padding:2px 6px;font:10px monospace;z-index:99;"
    ></div>
    <script>
      var myMap = null;
      var markers = {};
      var received = 0;
      var pending = [];

      function debugStatus() {
        var el = document.getElementById("dbg");
        if (!el) return;
        var last = window.__last
          ? " last=" + window.__last[1].toFixed(5) + "," + window.__last[2].toFixed(5)
          : "";
        el.textContent =
          "INIT:" + (myMap ? "ok" : "waiting") + " CALLS:" + received + last;
      }

      function fitConvoy() {
        var ids = Object.keys(markers);
        if (!ids.length || !myMap) return;
        if (ids.length === 1) {
          myMap.jumpTo({
            center: markers[ids[0]].getLngLat().toArray(),
            zoom: 14,
          });
          return;
        }
        var lats = [];
        var lngs = [];
        ids.forEach(function (id) {
          var p = markers[id].getLngLat();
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

      function upsertMarker(userId, lat, lng) {
        if (!myMap) return;
        var id = "u" + userId;
        var pos = [lng, lat];
        if (markers[id]) {
          markers[id].setLngLat(pos);
        } else {
          var el = document.createElement("div");
          el.style.cssText =
            "width:16px;height:16px;border-radius:50%;background:#0e7490;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.4);";
          markers[id] = new OlaMaps.Marker({ element: el, anchor: "center" })
            .setLngLat(pos)
            .addTo(myMap);
        }
        fitConvoy();
      }

      //? Defined immediately — early calls queue until the map is ready
      window.updateConvoyMarker = function (userId, lat, lng) {
        received++;
        window.__last = [userId, lat, lng];
        debugStatus();
        if (!myMap) {
          pending.push([userId, lat, lng]);
          return;
        }
        upsertMarker(userId, lat, lng);
      };

      function onMessage(event) {
        try {
          var data = JSON.parse(event.data);
          if (data && data.type === "location") {
            window.updateConvoyMarker(data.userId, data.lat, data.lng);
          }
        } catch (err) {}
      }
      document.addEventListener("message", onMessage);
      window.addEventListener("message", onMessage);

      (async () => {
        const olaMaps = new OlaMaps({
          apiKey: "${process.env.EXPO_PUBLIC_OLA_MAPS_KEY}",
        });
        myMap = await olaMaps.init({
          style:
            "https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json",
          container: "map",
          center: [${center[0]}, ${center[1]}],
          zoom: 14,
        });
        pending.forEach(function (p) {
          upsertMarker(p[0], p[1], p[2]);
        });
        pending = [];
        debugStatus();
      })();
    </script>
  </body>
</html>
`;

export default function LiveMapScreen() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  const webViewRef = useRef<ComponentRef<typeof WebView>>(null);
  const webReady = useRef(false);
  const queued = useRef<
    Array<{ userId: number; lat: number; lng: number }>
  >([]);
  const [initialCenter, setInitialCenter] = useState<
    [number, number] | null
  >(null);
  const { user } = useAuth();

  const injectLocation = (data: {
    userId: number;
    lat: number;
    lng: number;
  }) => {
    webViewRef.current?.injectJavaScript(
      `window.updateConvoyMarker(${data.userId}, ${data.lat}, ${data.lng}); true;`,
    );
  };

  //? Positions received while the page loads are buffered, then flushed
  //? the moment it is ready — nothing is lost, no waiting for the next tick
  const flushQueued = () => {
    if (webReady.current) return;
    webReady.current = true;
    queued.current.forEach((item) => injectLocation(item));
    queued.current = [];
    //? Seed the user's own dot instantly at the map's opening position
    if (user?.userId && initialCenter) {
      injectLocation({
        userId: user.userId,
        lat: initialCenter[1],
        lng: initialCenter[0],
      });
    }
  };

  const queueLocation = (data: {
    userId: number;
    lat: number;
    lng: number;
  }) => {
    if (!webReady.current) {
      queued.current.push(data);
      return;
    }
    injectLocation(data);
  };

  //? Open the map centered on the user's real position
  useEffect(() => {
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
      }
    })();
  }, []);

  //? Socket positions -> the WebView, scoped to this trip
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
      queueLocation(data);
    };
    socket.on("location:update", handleLocation);
    return () => {
      socket.off("location:update", handleLocation);
    };
  }, [tripId]);

  return (
    <SafeAreaView style={styles.screen}>
      <AppHeader title="Live Map" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mapCard}>
          {initialCenter ? (
            <WebView
              ref={webViewRef}
              source={{ html: buildMapHtml(initialCenter) }}
              style={styles.mapWeb}
              startInLoadingState
              onLoadEnd={flushQueued}
            />
          ) : (
            <View style={styles.locating}>
              <Text style={styles.locatingText}>Finding your location…</Text>
            </View>
          )}
        </View>

        <View style={styles.infoBanner}>
          <Feather name="radio" size={14} color={colors.tertiary} />
          <Text style={styles.infoText}>
            Markers appear here as convoy members share their live location.
          </Text>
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
  mapCard: {
    height: 320,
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
    backgroundColor: colors.tertiaryLight,
  },
  locatingText: {
    fontSize: typography.size.sm,
    color: colors.neutral.body,
  },
  infoBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
  },
  infoText: {
    flex: 1,
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
});
