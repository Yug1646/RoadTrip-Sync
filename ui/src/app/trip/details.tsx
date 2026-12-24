//? React & React Native
import { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

//? Expo
import { useLocalSearchParams, useRouter } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import * as Clipboard from "expo-clipboard";
import * as Location from "expo-location";

//? Components & Styles
import AppHeader from "@/components/ui/AppHeader";
import Banner from "@/components/ui/Banner";
import {
  borderRadius,
  colors,
  globalStyles,
  spacing,
  typography,
} from "@/constants/theme";

//? Services
import {
  deleteTrip,
  getTripById,
  getTripVehicles,
  updateTrip,
} from "@/services/trips";
import { useAuth } from "@/contexts/AuthContext";
import { leaveTrip } from "@/services/vehicles";
import { socket } from "@/services/socket";

//? Types
import type { TripResponse } from "@/types/trip";
import type { VehicleResponse } from "@/types/vehicles";

export default function DetailsScreen() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  const [trip, setTrip] = useState<TripResponse | null>(null);
  const [vehicles, setVehicles] = useState<VehicleResponse[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    "start" | "complete" | "leave" | "delete" | null
  >(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [codeCopied, setCodeCopied] = useState(false);
  const [gpsState, setGpsState] = useState<"idle" | "sharing" | "denied">(
    "idle",
  );
  const { user } = useAuth();
  const router = useRouter();

  const handleCopyCode = async () => {
    if (!trip?.joinCode) return;
    await Clipboard.setStringAsync(trip.joinCode);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 1500);
  };

  const isCreator =
    trip != null && user != null && trip.createdBy === user.userId;

  //? Any driver in the convoy may report arrival
  const isMember =
    trip != null &&
    user != null &&
    vehicles.some((vehicle) => vehicle.driverId === user.userId);

  const handleStartTrip = async () => {
    if (!tripId) return;
    setActionError(null);
    setBusyAction("start");
    try {
      const updated = await updateTrip(tripId, { status: "active" });
      setTrip(updated);
      setNotice("Trip started");
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Something went wrong",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleLeaveTrip = async () => {
    if (!tripId || !user) return;
    const myVehicle = vehicles.find((v) => v.driverId === user.userId);
    if (!myVehicle) return;
    setActionError(null);
    setBusyAction("leave");
    try {
      await leaveTrip(tripId, myVehicle.vehicleId);
      router.replace("/trips");
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Something went wrong",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const performCompleteTrip = async () => {
    if (!tripId) return;
    setActionError(null);
    setBusyAction("complete");
    try {
      const updated = await updateTrip(tripId, { status: "completed" });
      setTrip(updated);
      setNotice("Trip completed");
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Something went wrong",
      );
    } finally {
      setBusyAction(null);
    }
  };

  //? Completion is irreversible — confirm on every platform
  const handleCompleteTrip = () => {
    const message =
      "Mark this trip as completed for all members? This cannot be undone.";
    if (Platform.OS === "web") {
      if (window.confirm(message)) {
        performCompleteTrip();
      }
      return;
    }
    Alert.alert("Complete Trip", message, [
      { text: "Cancel", style: "cancel" },
      { text: "Complete", style: "destructive", onPress: performCompleteTrip },
    ]);
  };

  //? GPS — share position with the convoy while the trip is active
  useEffect(() => {
    if (trip?.status !== "active" || !isMember || !tripId) {
      setGpsState("idle");
      return;
    }
    let watcher: Location.LocationSubscription | null = null;
    let cancelled = false;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (status !== "granted") {
        setGpsState("denied");
        return;
      }
      watcher = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 4000,
          distanceInterval: 10,
        },
        (position) => {
          socket.emit("location:update", {
            tripId,
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
      );
      if (cancelled) {
        watcher.remove();
        return;
      }
      setGpsState("sharing");
    })();

    return () => {
      cancelled = true;
      watcher?.remove();
    };
  }, [trip?.status, isMember, tripId]);

  const performDeleteTrip = async () => {
    if (!tripId) return;
    setActionError(null);
    setBusyAction("delete");
    try {
      await deleteTrip(tripId);
      router.replace("/trips");
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Something went wrong",
      );
    } finally {
      setBusyAction(null);
    }
  };

  //? Deletion removes the trip for every member — confirm on every platform
  const handleDeleteTrip = () => {
    const message =
      "Delete this trip permanently? All members will lose access to it.";
    if (Platform.OS === "web") {
      if (window.confirm(message)) {
        performDeleteTrip();
      }
      return;
    }
    Alert.alert("Delete Trip", message, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: performDeleteTrip },
    ]);
  };

  useEffect(() => {
    if (!tripId) return;

    setLoadError(null);
    const handleTripError = (data: { message: string }) => {
      console.log("JOIN REJECTED:", data.message);
      setLoadError(data.message);
    };
    const joinRoom = () => {
      console.log("Attempting to join trip:", tripId);
      socket.emit("trip:join", { tripId });
    };
    const loadLobby = () => {
      Promise.all([
        getTripById(tripId).then(setTrip),
        getTripVehicles(tripId).then(setVehicles),
      ]).catch((error) => {
        const message =
          error instanceof Error ? error.message : "Something went wrong";
        console.log("LOBBY FAILED:", message);
        setLoadError(message);
      });
    };

    socket.on("trip:error", handleTripError);
    if (socket.connected) joinRoom();
    loadLobby();

    const handleReconnect = () => {
      console.log("Reconnected — rejoining trip:", tripId);
      joinRoom();
      loadLobby();
    };
    socket.on("connect", handleReconnect);
    return () => {
      socket.off("trip:error", handleTripError);
      socket.off("connect", handleReconnect);
    };
  }, [tripId]);

  return (
    <SafeAreaView style={styles.screen}>
      <AppHeader title="Convoy Lobby" />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {trip ? (
          <View style={[globalStyles.card, styles.tripCard]}>
            <Text style={globalStyles.h2}>{trip.name}</Text>
            <View style={styles.routeRow}>
              <Feather name="map-pin" size={12} color={colors.neutral.body} />
              <Text style={globalStyles.body}>
                {trip.startLocation} → {trip.endLocation}
              </Text>
            </View>
            <View style={styles.joinCodeRow}>
              <Text style={styles.joinCodeLabel}>JOIN CODE</Text>
              <Text style={styles.joinCode}>{trip.joinCode}</Text>
              <Pressable style={styles.copyButton} onPress={handleCopyCode}>
                <Feather name="copy" size={14} color={colors.primary} />
                <Text style={styles.copyText}>
                  {codeCopied ? "Copied!" : "Copy"}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : loadError ? (
          <Banner message={loadError} />
        ) : (
          <Text style={globalStyles.body}>Loading trip…</Text>
        )}

        <View style={[globalStyles.card, styles.rosterCard]}>
          <Text style={[globalStyles.h3, styles.sectionTitle]}>
            Travel Group
          </Text>
          {vehicles.map((vehicle) => (
            <View key={vehicle.vehicleId} style={styles.rosterRow}>
              <View style={styles.memberAvatar}>
                <Text style={styles.memberAvatarText}>
                  {vehicle.username.charAt(0)}
                </Text>
              </View>
              <View style={styles.memberInfo}>
                <Text style={styles.memberName}>{vehicle.username}</Text>
                <Text style={styles.memberMeta}>{vehicle.type}</Text>
              </View>
              <View style={styles.memberStatus}>
                {vehicle.driverId === trip?.createdBy && (
                  <View style={styles.hostPill}>
                    <Text style={styles.hostPillText}>HOST</Text>
                  </View>
                )}
                <Feather name="radio" size={12} color={colors.tertiary} />
              </View>
            </View>
          ))}
        </View>

        {trip?.status === "active" && (
          <Pressable
            style={styles.mapLink}
            onPress={() => router.push(`/trip/live-map?tripId=${tripId}`)}
          >
            <Feather name="map" size={16} color={colors.tertiary} />
            <Text style={styles.mapLinkText}>Open Live Map</Text>
            <Feather name="chevron-right" size={14} color={colors.tertiary} />
          </Pressable>
        )}

        {isCreator && trip?.status === "planned" && (
          <View style={styles.actionsColumn}>
            <Pressable
              style={styles.startButton}
              onPress={handleStartTrip}
              disabled={busyAction !== null}
            >
              <Feather name="play" size={16} color={colors.neutral.white} />
              <Text style={styles.startButtonText}>
                {busyAction === "start" ? "Starting…" : "Start Trip"}
              </Text>
            </Pressable>
            <Pressable
              style={styles.deleteButton}
              onPress={handleDeleteTrip}
              disabled={busyAction !== null}
            >
              <Feather name="trash-2" size={16} color={colors.secondary} />
              <Text style={styles.deleteButtonText}>Delete Trip</Text>
            </Pressable>
            {actionError && <Banner message={actionError} />}
          </View>
        )}

        {isMember && trip?.status === "active" && (
          <View style={styles.actionsColumn}>
            <Pressable
              style={styles.completeButton}
              onPress={handleCompleteTrip}
              disabled={busyAction !== null}
            >
              <Feather name="flag" size={16} color={colors.neutral.white} />
              <Text style={styles.completeButtonText}>
                {busyAction === "complete" ? "Completing…" : "Complete Trip"}
              </Text>
            </Pressable>
            {actionError && <Banner message={actionError} />}
          </View>
        )}

        {isMember && !isCreator && trip?.status === "planned" && (
          <View style={styles.actionsColumn}>
            <Pressable
              style={styles.leaveButton}
              onPress={handleLeaveTrip}
              disabled={busyAction !== null}
            >
              <Feather name="log-out" size={16} color={colors.secondary} />
              <Text style={styles.leaveButtonText}>
                {busyAction === "leave" ? "Leaving…" : "Leave Trip"}
              </Text>
            </Pressable>
            {actionError && <Banner message={actionError} />}
          </View>
        )}

        {notice && <Banner tone="success" message={notice} />}

        <View style={styles.telemetryBanner}>
          <Feather name="radio" size={14} color={colors.tertiary} />
          <Text style={styles.telemetryText}>
            {trip?.status === "active" && gpsState === "sharing"
              ? "Live location sharing is on — the convoy sees your position."
              : trip?.status === "active" && gpsState === "denied"
                ? "Location permission is off — enable it to share live tracking."
                : "Live tracking comes online once the trip starts."}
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
  tripCard: {
    gap: spacing.sm,
    alignSelf: "stretch",
  },
  routeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  joinCodeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    alignSelf: "flex-start",
  },
  joinCodeLabel: {
    fontSize: 10,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.body,
  },
  joinCode: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
    letterSpacing: 2,
  },
  copyButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.xs,
  },
  copyText: {
    fontSize: typography.size.xs,
    color: colors.primary,
    fontFamily: typography.fontFamily.medium,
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
  memberStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  hostPill: {
    backgroundColor: colors.secondaryLight,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  hostPillText: {
    fontSize: 10,
    fontFamily: typography.fontFamily.bold,
    color: colors.secondary,
  },
  mapLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
  },
  mapLinkText: {
    flex: 1,
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.semibold,
    color: colors.primary,
  },
  actionsColumn: {
    gap: spacing.sm,
  },
  startButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.secondary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
  },
  startButtonText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.white,
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.secondaryLight,
    backgroundColor: colors.neutral.card,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
  },
  deleteButtonText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.medium,
    color: colors.secondary,
  },
  completeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.tertiary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
  },
  completeButtonText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.white,
  },
  leaveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.secondaryLight,
    backgroundColor: colors.neutral.card,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
  },
  leaveButtonText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.medium,
    color: colors.secondary,
  },
  telemetryBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
  },
  telemetryText: {
    flex: 1,
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
});
