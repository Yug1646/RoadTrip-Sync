//? React & React Native
import { useCallback, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

//? Expo
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import Feather from "@expo/vector-icons/Feather";

//? Components & Styles
import {
  borderRadius,
  colors,
  globalStyles,
  spacing,
  typography,
} from "@/constants/theme";
import TripCard from "@/components/trips/TripCard";
import FilterChips from "@/components/ui/FilterChips";

//? Services
import { getMyTrips } from "@/services/trips";

//? Types
import type { Trip, TripStatus } from "@/types/trip";

type Filter = "all" | TripStatus;

const CHIPS: { key: Filter; label: string }[] = [
  { key: "all", label: "All Trips" },
  { key: "active", label: "Active" },
  { key: "planned", label: "Planned" },
  { key: "completed", label: "Completed" },
];

export default function TripsScreen() {
  const router = useRouter();
  const { status } = useLocalSearchParams<{ status?: string }>();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [trips, setTrips] = useState<Trip[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadTrips = useCallback(async () => {
    try {
      const data = await getMyTrips();
      setTrips(data);
    } catch (error) {
      console.log(
        "TRIPS FAILED:",
        error instanceof Error ? error.message : error,
      );
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadTrips();
    setRefreshing(false);
  }, [loadTrips]);

  useFocusEffect(
    useCallback(() => {
      loadTrips();
      //? Profile's "Planned Trips" row opens this tab pre-filtered
      if (
        status === "planned" ||
        status === "active" ||
        status === "completed"
      ) {
        setFilter(status);
      }
    }, [loadTrips, status]),
  );

  const countFor = (status: TripStatus) =>
    trips.filter((trip) => trip.status === status).length;

  const chipItems = CHIPS.map((chip) => ({
    key: chip.key,
    label:
      chip.key === "all" ? chip.label : `${chip.label} (${countFor(chip.key)})`,
  }));

  //? Active trips surface first, then planned, then completed
  const STATUS_ORDER: Record<TripStatus, number> = {
    active: 0,
    planned: 1,
    completed: 2,
  };

  const visibleTrips = trips
    .filter((trip) => filter === "all" || trip.status === filter)
    .filter((trip) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        trip.name.toLowerCase().includes(q) ||
        trip.startLocation.toLowerCase().includes(q) ||
        trip.endLocation.toLowerCase().includes(q)
      );
    })
    .sort(
      (a, b) => (STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3),
    );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.secondary}
          colors={[colors.secondary]}
        />
      }
    >
      <View style={styles.searchWrap}>
        <Feather name="search" size={16} color={colors.neutral.placeholder} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search trips or places..."
          placeholderTextColor={colors.neutral.placeholder}
          autoCapitalize="none"
          value={query}
          onChangeText={setQuery}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery("")}>
            <Feather
              name="x-circle"
              size={16}
              color={colors.neutral.placeholder}
            />
          </Pressable>
        )}
      </View>

      <FilterChips
        items={chipItems}
        active={filter}
        onSelect={(key) => setFilter(key as Filter)}
      />

      <View style={styles.list}>
        {visibleTrips.map((trip) => (
          <TripCard
            key={trip.id}
            trip={trip}
            onPress={() => router.push(`/trip/details?tripId=${trip.id}`)}
          />
        ))}
        {visibleTrips.length === 0 && (
          <View style={styles.emptyState}>
            <Feather
              name="compass"
              size={28}
              color={colors.neutral.placeholder}
            />
            <Text style={styles.emptyTitle}>No trips found</Text>
            <Text style={globalStyles.body}>
              Try a different name or clear the filters.
            </Text>
          </View>
        )}
      </View>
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
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    paddingVertical: spacing.sm,
    fontSize: typography.size.sm,
    color: colors.primary,
  },
  list: {
    gap: spacing.md,
  },
  emptyState: {
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.lg,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.xs,
  },
  emptyTitle: {
    fontSize: typography.size.md,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
});
