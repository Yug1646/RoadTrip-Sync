//? React & React Native
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

//? Expo
import { useRouter } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import * as Clipboard from "expo-clipboard";
import * as Location from "expo-location";

//? Components & Styles
import AppHeader from "@/components/ui/AppHeader";
import {
  borderRadius,
  colors,
  globalStyles,
  spacing,
  typography,
} from "@/constants/theme";

//? Services
import { MODE_OPTIONS } from "@/constants/modes";
import { createTrip } from "@/services/trips";
import {
  autocompletePlaces,
  geocodeText,
  placeDetailsCoords,
  reverseGeocode,
  type PlaceSuggestion,
} from "@/services/ola";

//? Types
import type { TravelMode } from "@/types/trip";

export default function CreateScreen() {
  const [tripName, setTripName] = useState("");
  const [startLocation, setStartLocation] = useState("");
  const [destination, setDestination] = useState("");
  const [mode, setMode] = useState<TravelMode>("car");
  const [transitName, setTransitName] = useState("");
  const [created, setCreated] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [activeField, setActiveField] = useState<
    "start" | "destination" | null
  >(null);
  const [locating, setLocating] = useState(false);
  const [startCoords, setStartCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [endCoords, setEndCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [createdTripId, setCreatedTripId] = useState<string | null>(null);
  const router = useRouter();

  //? Debounced place suggestions for whichever location field is active
  useEffect(() => {
    const query =
      activeField === "start"
        ? startLocation
        : activeField === "destination"
          ? destination
          : "";
    const trimmed = query.trim();
    if (!activeField || trimmed.length < 3) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setSuggestions(await autocompletePlaces(trimmed));
      } catch {
        setSuggestions([]);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [startLocation, destination, activeField]);

  const pickSuggestion = async (suggestion: PlaceSuggestion) => {
    const shortName = suggestion.mainText || suggestion.description;
    let coords: { lat: number; lng: number } | null = null;
    if (
      typeof suggestion.lat === "number" &&
      typeof suggestion.lng === "number"
    ) {
      coords = { lat: suggestion.lat, lng: suggestion.lng };
    } else if (suggestion.placeId) {
      coords = await placeDetailsCoords(suggestion.placeId);
    }
    if (!coords) {
      coords = await geocodeText(shortName);
    }
    if (activeField === "start") {
      setStartLocation(shortName);
      setStartCoords(coords);
    } else {
      setDestination(shortName);
      setEndCoords(coords);
    }
    setSuggestions([]);
    setActiveField(null);
  };

  //? GPS -> reverse geocode -> a real address in the start field
  const handleUseCurrentLocation = async () => {
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setStartLocation("");
        setLocating(false);
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const address = await reverseGeocode(coords.latitude, coords.longitude);
      setStartLocation(
        address ?? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
      );
      setStartCoords({ lat: coords.latitude, lng: coords.longitude });
      setActiveField(null);
      setSuggestions([]);
    } catch {
      console.log("CURRENT LOCATION FAILED");
    } finally {
      setLocating(false);
    }
  };

  const handleCopyCode = async () => {
    if (!joinCode) return;
    await Clipboard.setStringAsync(joinCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const selectedMode =
    MODE_OPTIONS.find((option) => option.value === mode) ?? MODE_OPTIONS[0];

  const handleCreate = async () => {
    if (!tripName.trim() || !startLocation.trim() || !destination.trim())
      return;
    if (
      (mode === "public_transport" || mode === "other") &&
      !transitName.trim()
    )
      return;

    try {
      const response = await createTrip({
        name: tripName,
        startLocation,
        endLocation: destination,
        type: mode,
        startLat: startCoords?.lat,
        startLng: startCoords?.lng,
        endLat: endCoords?.lat,
        endLng: endCoords?.lng,
      });
      setJoinCode(response.joinCode);
      setCreatedTripId(String(response.id));
      setCreated(true);
    } catch (error) {
      console.log(
        "CREATE FAILED:",
        error instanceof Error ? error.message : error,
      );
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.scroll}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <AppHeader title="Create Trip" />

          <View style={styles.pillRow}>
            <View
              style={[styles.pill, { backgroundColor: colors.secondaryLight }]}
            >
              <Text style={[styles.pillText, { color: colors.secondary }]}>
                HOST SETUP
              </Text>
            </View>
          </View>

          <Text style={globalStyles.h1}>Start a Trip</Text>
          <Text style={globalStyles.body}>
            Set your waypoints, pick vehicle dynamics, and distribute the room
            sync code to fellow drivers.
          </Text>

          <View style={[globalStyles.card, styles.formGap]}>
            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Trip Name</Text>
                <Feather
                  name="flag"
                  size={16}
                  color={colors.neutral.placeholder}
                />
              </View>
              <View style={styles.inputWrap}>
                <Feather
                  name="flag"
                  size={16}
                  color={colors.neutral.placeholder}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Trip Title"
                  placeholderTextColor={colors.neutral.placeholder}
                  value={tripName}
                  onChangeText={setTripName}
                />
              </View>
            </View>

            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Starting Location</Text>
                <Feather
                  name="target"
                  size={14}
                  color={colors.neutral.placeholder}
                />
              </View>
              <View style={styles.inputWrap}>
                <Feather
                  name="target"
                  size={16}
                  color={colors.neutral.placeholder}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Search starting point"
                  placeholderTextColor={colors.neutral.placeholder}
                  value={startLocation}
                  onChangeText={(text) => {
                    setActiveField("start");
                    setStartCoords(null);
                    setStartLocation(text);
                  }}
                  onFocus={() => setActiveField("start")}
                />
              </View>
              <Pressable
                style={styles.currentLocationButton}
                onPress={handleUseCurrentLocation}
                disabled={locating}
              >
                <Feather
                  name={locating ? "loader" : "navigation"}
                  size={14}
                  color={colors.tertiary}
                />
                <Text style={styles.currentLocationText}>
                  {locating ? "Locating…" : "Use my current location"}
                </Text>
              </Pressable>
              {activeField === "start" && suggestions.length > 0 && (
                <View style={styles.suggestionsCard}>
                  {suggestions.map((suggestion) => (
                    <Pressable
                      key={suggestion.placeId || suggestion.description}
                      style={styles.suggestionRow}
                      onPress={() => pickSuggestion(suggestion)}
                    >
                      <Feather
                        name="map-pin"
                        size={14}
                        color={colors.tertiary}
                      />
                      <Text style={styles.suggestionText} numberOfLines={2}>
                        {suggestion.description}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Destination</Text>
                <Feather
                  name="map-pin"
                  size={14}
                  color={colors.neutral.placeholder}
                />
              </View>
              <View style={styles.inputWrap}>
                <Feather
                  name="map-pin"
                  size={16}
                  color={colors.neutral.placeholder}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Search destination"
                  placeholderTextColor={colors.neutral.placeholder}
                  value={destination}
                  onChangeText={(text) => {
                    setActiveField("destination");
                    setEndCoords(null);
                    setDestination(text);
                  }}
                  onFocus={() => setActiveField("destination")}
                />
              </View>
              {activeField === "destination" && suggestions.length > 0 && (
                <View style={styles.suggestionsCard}>
                  {suggestions.map((suggestion) => (
                    <Pressable
                      key={suggestion.placeId || suggestion.description}
                      style={styles.suggestionRow}
                      onPress={() => pickSuggestion(suggestion)}
                    >
                      <Feather
                        name="map-pin"
                        size={14}
                        color={colors.tertiary}
                      />
                      <Text style={styles.suggestionText} numberOfLines={2}>
                        {suggestion.description}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Your Travel Mode</Text>
                <Text style={styles.labelHint}>
                  {selectedMode.label} Selected
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.modeRow}
              >
                {MODE_OPTIONS.map((option) => {
                  const isSelected = mode === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      style={[
                        styles.modeChip,
                        isSelected && styles.modeChipActive,
                      ]}
                      onPress={() => setMode(option.value)}
                    >
                      <MaterialIcons
                        name={option.icon}
                        size={16}
                        color={
                          isSelected ? colors.neutral.white : colors.primary
                        }
                      />
                      <Text
                        style={[
                          styles.modeChipText,
                          isSelected && styles.modeChipTextActive,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {(mode === "public_transport" || mode === "other") && (
              <View style={styles.field}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Transit Name</Text>
                </View>
                <View style={styles.inputWrap}>
                  <Feather
                    name="briefcase"
                    size={16}
                    color={colors.neutral.placeholder}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Enter route or vehicle name"
                    placeholderTextColor={colors.neutral.placeholder}
                    value={transitName}
                    onChangeText={setTransitName}
                  />
                </View>
              </View>
            )}

            <Pressable style={styles.createButton} onPress={handleCreate}>
              <Feather name="plus" size={16} color={colors.neutral.white} />
              <Text style={styles.createButtonText}>Create Trip</Text>
            </Pressable>
          </View>

          {created && (
            <View style={styles.createdWrap}>
              <View style={styles.pillRow}>
                <View
                  style={[
                    styles.pill,
                    { backgroundColor: colors.secondaryLight },
                  ]}
                >
                  <Feather name="settings" size={12} color={colors.secondary} />
                  <Text style={[styles.pillText, { color: colors.secondary }]}>
                    Trip Created 🎉
                  </Text>
                </View>
                <View
                  style={[
                    styles.pill,
                    { backgroundColor: colors.tertiaryLight },
                  ]}
                >
                  <Text style={[styles.pillText, { color: colors.tertiary }]}>
                    Ready to Join
                  </Text>
                </View>
              </View>

              <View style={[globalStyles.card, styles.createdCard]}>
                <Text style={styles.createdLabel}>LIVE ROUTE SYNC</Text>
                <View style={styles.createdRouteRow}>
                  <Text style={globalStyles.h2}>{startLocation}</Text>
                  <Feather
                    name="arrow-right"
                    size={18}
                    color={colors.secondary}
                  />
                  <Text style={globalStyles.h2}>{destination}</Text>
                </View>
                <View style={styles.createdMetaRow}>
                  <Feather
                    name="map-pin"
                    size={12}
                    color={colors.neutral.body}
                  />
                  <Text style={styles.createdMeta}>
                    Convoy ready — share the passcode with your group
                  </Text>
                </View>

                <View style={styles.passcodeCard}>
                  <View style={styles.passcodeHeader}>
                    <Text style={styles.passcodeLabel}>
                      DRIVER LOBBY PASSCODE
                    </Text>
                    <View style={styles.livePill}>
                      <View style={styles.liveDot} />
                      <Text style={styles.livePillText}>Live Session</Text>
                    </View>
                  </View>
                  <Text style={styles.passcodeText}>{joinCode}</Text>
                  <Text style={styles.passcodeHint}>
                    Convoy companions can enter this passcode in their app to
                    link up instantly.
                  </Text>
                </View>

                <View style={styles.actionRow}>
                  <Pressable style={styles.actionButton} onPress={handleCopyCode}>
                    <Feather name="copy" size={16} color={colors.primary} />
                    <Text style={styles.actionButtonText}>
                      {copied ? "Copied!" : "Copy Code"}
                    </Text>
                  </Pressable>
                  <Pressable style={styles.actionButton}>
                    <Feather name="share" size={16} color={colors.primary} />
                    <Text style={styles.actionButtonText}>Share Invite</Text>
                  </Pressable>
                </View>

                <Pressable
                  style={styles.lobbyButton}
                  onPress={() =>
                    router.push({
                      pathname: "/trip/details",
                      params: { tripId: createdTripId ?? "" },
                    })
                  }
                >
                  <Text style={styles.lobbyButtonText}>
                    Continue to Convoy Lobby
                  </Text>
                  <Feather
                    name="arrow-right"
                    size={16}
                    color={colors.secondary}
                  />
                </Pressable>
              </View>
            </View>
          )}

          <View style={styles.telemetryBanner}>
            <View style={styles.telemetryIconTile}>
              <Feather name="disc" size={16} color={colors.tertiary} />
            </View>
            <View style={styles.telemetryText}>
              <Text style={styles.telemetryTitle}>
                Automatic Telemetry Active
              </Text>
              <Text style={styles.telemetryBody}>
                Waypoints, route alerts, and pit-stop pauses will synchronize
                across all joined dashboards in real time.
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.neutral.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  currentLocationButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    alignSelf: "flex-start",
    paddingVertical: spacing.xs,
  },
  currentLocationText: {
    fontSize: typography.size.xs,
    fontFamily: typography.fontFamily.semibold,
    color: colors.tertiary,
  },
  suggestionsCard: {
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.md,
    marginTop: spacing.xs,
  },
  suggestionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral.border,
  },
  suggestionText: {
    flex: 1,
    fontSize: typography.size.xs,
    color: colors.primary,
  },
  pillRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    alignSelf: "flex-start",
  },
  pillText: {
    fontSize: typography.size.xs,
    fontFamily: typography.fontFamily.bold,
  },
  formGap: {
    gap: spacing.md,
    alignSelf: "stretch",
  },
  field: {
    gap: spacing.xs,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  label: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.semibold,
    color: colors.primary,
  },
  labelHint: {
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
  },
  input: {
    flex: 1,
    paddingVertical: spacing.sm,
    fontSize: typography.size.sm,
    color: colors.primary,
  },
  modeRow: {
    gap: spacing.sm,
    paddingRight: spacing.md,
  },
  modeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
  },
  modeChipActive: {
    backgroundColor: colors.secondary,
  },
  modeChipText: {
    fontSize: typography.size.xs,
    fontFamily: typography.fontFamily.medium,
    color: colors.primary,
  },
  modeChipTextActive: {
    color: colors.neutral.white,
    fontFamily: typography.fontFamily.bold,
  },
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.secondary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
    marginTop: spacing.xs,
  },
  createButtonText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.white,
  },
  createdWrap: {
    gap: spacing.md,
  },
  createdCard: {
    gap: spacing.sm,
    alignSelf: "stretch",
  },
  createdLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.body,
  },
  createdRouteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  createdMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  createdMeta: {
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
  passcodeCard: {
    backgroundColor: colors.primary,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  passcodeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  passcodeLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.white,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: "rgba(255,255,255,0.08)",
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
  livePillText: {
    fontSize: typography.size.xs,
    color: colors.neutral.white,
  },
  passcodeText: {
    fontSize: 32,
    fontFamily: typography.fontFamily.bold,
    color: colors.secondaryLight,
    letterSpacing: 8,
    textAlign: "center",
  },
  passcodeHint: {
    fontSize: typography.size.xs,
    color: "rgba(255,255,255,0.7)",
    textAlign: "center",
  },
  actionRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
  },
  actionButtonText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.semibold,
    color: colors.primary,
  },
  lobbyButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
  },
  lobbyButtonText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.white,
  },
  telemetryBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
  },
  telemetryIconTile: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.full,
    backgroundColor: colors.tertiaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  telemetryText: {
    flex: 1,
    gap: 2,
  },
  telemetryTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.semibold,
    color: colors.primary,
  },
  telemetryBody: {
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
});
