//? React & React Native
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

//? Expo
import Feather from "@expo/vector-icons/Feather";
import WebView from "react-native-webview";

//? Components & Styles
import {
  borderRadius,
  colors,
  globalStyles,
  spacing,
  typography,
} from "@/constants/theme";
import AppHeader from "@/components/ui/AppHeader";

//? Services

//? Types

//? Static Ola Maps map — the Web SDK in one HTML page, hosted in a WebView.
//? Sockets + GPS markers arrive in Phase 6; center is hardcoded until then.
//? NOTE: Ola follows MapLibre's [longitude, latitude] center order!
const MAP_HTML = `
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
    <script>
      (async () => {
        const olaMaps = new OlaMaps({
          apiKey: "${process.env.EXPO_PUBLIC_OLA_MAPS_KEY}",
        });
        await olaMaps.init({
          style:
            "https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json",
          container: "map",
          center: [77.23, 28.61],
          zoom: 12,
        });
      })();
    </script>
  </body>
</html>
`;

//? Static roster — design phase. Real positions arrive with sockets + GPS
const ROSTER = [
  { id: "1", name: "Yug Jain", vehicle: "Car", live: true },
  { id: "2", name: "Tony Stark", vehicle: "Motorcycle", live: true },
  { id: "3", name: "Peter Parker", vehicle: "Transit", live: false },
];

export default function LiveMapScreen() {
  return (
    <SafeAreaView style={styles.screen}>
      <AppHeader title="Live Map" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mapCard}>
          <WebView
            source={{ html: MAP_HTML }}
            style={styles.mapWeb}
            startInLoadingState
          />
        </View>

        <View style={[globalStyles.card, styles.rosterCard]}>
          <Text style={[globalStyles.h3, styles.sectionTitle]}>
            Travel Group
          </Text>
          {ROSTER.map((member) => (
            <View key={member.id} style={styles.rosterRow}>
              <View style={styles.memberAvatar}>
                <Text style={styles.memberAvatarText}>
                  {member.name.charAt(0)}
                </Text>
              </View>
              <View style={styles.memberInfo}>
                <Text style={styles.memberName}>{member.name}</Text>
                <Text style={styles.memberMeta}>{member.vehicle}</Text>
              </View>
              <View
                style={[styles.livePill, !member.live && styles.livePillOff]}
              >
                <View
                  style={[styles.liveDot, !member.live && styles.liveDotOff]}
                />
                <Text
                  style={[styles.liveText, !member.live && styles.liveTextOff]}
                >
                  {member.live ? "Live" : "Offline"}
                </Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.infoBanner}>
          <Feather name="radio" size={14} color={colors.tertiary} />
          <Text style={styles.infoText}>
            Live tracking comes online with the convoy — positions update every
            few seconds once the trip is active.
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
  rosterCard: {
    gap: spacing.sm,
    alignSelf: "stretch",
  },
  sectionTitle: {
    marginBottom: spacing.xs,
  },
  rosterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  memberAvatar: {
    width: 34,
    height: 34,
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
