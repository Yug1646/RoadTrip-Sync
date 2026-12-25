//? React & React Native
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useCallback, useState } from "react";

//? Expo
import { useFocusEffect, useRouter } from "expo-router";
import Feather from "@expo/vector-icons/Feather";

//? Components & Styles
import {
  borderRadius,
  colors,
  globalStyles,
  spacing,
  typography,
} from "@/constants/theme";

//? Services
import { disconnectSocket } from "@/services/socket";
import { getMyTrips } from "@/services/trips";
import { useAuth } from "@/contexts/AuthContext";

//? Types
import type { Trip } from "@/types/trip";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export default function ProfileScreen() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [copied, setCopied] = useState(false);
  const { user, signOut } = useAuth();
  const router = useRouter();

  const loadProfile = useCallback(async () => {
    try {
      setTrips(await getMyTrips());
    } catch (error) {
      console.log(
        "TRIPS FAILED:",
        error instanceof Error ? error.message : error,
      );
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadProfile();
    }, [loadProfile]),
  );

  const plannedCount = trips.filter((trip) => trip.status === "planned").length;
  const completedCount = trips.filter(
    (trip) => trip.status === "completed",
  ).length;
  const hostedCount = user
    ? trips.filter((trip) => trip.createdBy === user.userId).length
    : 0;

  const joinedSince = user?.createdAt
    ? `${MONTHS[new Date(user.createdAt).getMonth()]} ${new Date(
        user.createdAt,
      ).getFullYear()}`
    : "—";

  //? Logging out ends the session — confirm on every platform
  const handleLogout = () => {
    const message = "Log out of RoadTrip Sync?";
    if (Platform.OS === "web") {
      if (window.confirm(message)) {
        performLogout();
      }
      return;
    }
    Alert.alert("Log Out", message, [
      { text: "Cancel", style: "cancel" },
      { text: "Log Out", style: "destructive", onPress: performLogout },
    ]);
  };

  const performLogout = () => {
    disconnectSocket();
    signOut();
    router.replace("/");
  };

  const handleInvite = async () => {
    const link = "https://roadtripsync.app";
    if (Platform.OS === "web") {
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      } catch {
        console.log("COPY FAILED: clipboard unavailable");
      }
      return;
    }
    try {
      await Share.share({
        message: `Plan your next convoy with RoadTrip Sync! ${link}`,
      });
    } catch (error) {
      console.log("SHARE FAILED:", error);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.profileBlock}>
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {user ? user.username.charAt(0) : "?"}
            </Text>
          </View>
          <Pressable
            style={styles.editBadge}
            onPress={() => router.push("/profile-edit")}
          >
            <Feather name="edit-2" size={12} color={colors.neutral.white} />
          </Pressable>
        </View>
        <Text style={globalStyles.h2}>
          {user ? user.username : "Loading profile…"}
        </Text>
        <Text style={globalStyles.body}>
          {user ? user.email : "Ready for your next trip"}
        </Text>
      </View>

      <View style={styles.statsCard}>
        <Text style={[globalStyles.h3, styles.statsTitle]}>Trip Stats</Text>
        <View style={styles.statsRow}>
          <View style={styles.statTile}>
            <Text style={styles.statValue}>{joinedSince}</Text>
            <Text style={styles.statLabel}>Joined</Text>
          </View>
          <View style={styles.statTile}>
            <Text style={styles.statValue}>{hostedCount}</Text>
            <Text style={styles.statLabel}>Trips Hosted</Text>
          </View>
          <View style={styles.statTile}>
            <Text style={styles.statValue}>{completedCount}</Text>
            <Text style={styles.statLabel}>Trips Completed</Text>
          </View>
        </View>
      </View>

      <View style={styles.prefsCard}>
        <Pressable
          style={styles.prefRow}
          onPress={() => router.push("/trips?status=planned")}
        >
          <View style={styles.prefIconTile}>
            <Feather name="clock" size={16} color={colors.tertiary} />
          </View>
          <View style={styles.prefText}>
            <Text style={styles.prefTitle}>Planned Trips</Text>
            <Text style={styles.prefSubtitle}>Trips waiting to start</Text>
          </View>
          <View style={styles.prefTrailing}>
            <Text style={styles.prefTrailingText}>{plannedCount}</Text>
            <Feather
              name="chevron-right"
              size={14}
              color={colors.neutral.placeholder}
            />
          </View>
        </Pressable>
      </View>

      <Pressable style={styles.prefsCard} onPress={handleInvite}>
        <View style={styles.prefRow}>
          <View style={styles.prefIconTile}>
            <Feather name="share-2" size={16} color={colors.tertiary} />
          </View>
          <View style={styles.prefText}>
            <Text style={styles.prefTitle}>Invite Friends</Text>
            <Text style={styles.prefSubtitle}>
              {copied ? "Link copied!" : "Grow the convoy"}
            </Text>
          </View>
          <Feather
            name="chevron-right"
            size={14}
            color={colors.neutral.placeholder}
          />
        </View>
      </Pressable>

      <Pressable style={styles.logoutButton} onPress={handleLogout}>
        <Feather name="log-out" size={16} color={colors.secondary} />
        <Text style={styles.logoutText}>Log Out</Text>
      </Pressable>

      <Text style={styles.versionText}>RoadTrip Sync</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.neutral.background,
  },
  content: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  profileBlock: {
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  avatarWrap: {
    marginBottom: spacing.xs,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: borderRadius.full,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: typography.size.title,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.white,
  },
  editBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 26,
    height: 26,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.neutral.background,
  },
  statsCard: {
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  statsTitle: {
    marginBottom: spacing.xs,
  },
  statsRow: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  statTile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  statValue: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
  statLabel: {
    fontSize: 10,
    color: colors.neutral.body,
    textAlign: "center",
  },
  prefsCard: {
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  prefIconTile: {
    width: 34,
    height: 34,
    borderRadius: borderRadius.md,
    backgroundColor: colors.tertiaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  prefText: {
    flex: 1,
    gap: 1,
  },
  prefTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.semibold,
    color: colors.primary,
  },
  prefSubtitle: {
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
  prefTrailing: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  prefTrailingText: {
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.secondaryLight,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
  },
  logoutText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.secondary,
  },
  versionText: {
    fontSize: typography.size.xs,
    color: colors.neutral.placeholder,
    textAlign: "center",
  },
});
