//? React & React Native
import { useEffect, useRef, useState, type ComponentRef } from "react";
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
import { useLocalSearchParams, useRouter } from "expo-router";
import Feather from "@expo/vector-icons/Feather";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";

//? Components & Styles
import { borderRadius, colors, spacing, typography } from "@/constants/theme";
import AppHeader from "@/components/ui/AppHeader";
import Banner from "@/components/ui/Banner";

//? Services
import { MODE_OPTIONS } from "@/constants/modes";
import { joinTrip } from "@/services/trips";

//? Types
import type { TravelMode } from "@/types/trip";

const CODE_LENGTH = 6;

export default function JoinScreen() {
  const { code: codeParam } = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState<string[]>(() => {
    const chars = (codeParam ?? "")
      .replace(/[^A-Za-z0-9]/g, "")
      .toUpperCase()
      .slice(0, CODE_LENGTH)
      .split("");
    return Array.from(
      { length: CODE_LENGTH },
      (_, index) => chars[index] ?? "",
    );
  });
  const [mode, setMode] = useState<TravelMode>("car");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joinedTrip, setJoinedTrip] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const inputRefs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);
  const router = useRouter();

  const codeString = code.join("");
  const isCodeComplete = codeString.length === CODE_LENGTH;

  const handleChange = (index: number, text: string) => {
    setJoinError(null);
    const chars = text.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    const next = [...code];

    if (!chars) {
      next[index] = "";
      setCode(next);
      return;
    }

    let cursor = index;
    for (const char of chars) {
      if (cursor >= CODE_LENGTH) break;
      next[cursor] = char;
      cursor += 1;
    }
    setCode(next);
    inputRefs.current[Math.min(cursor, CODE_LENGTH - 1)]?.focus();
  };

  const handleBackspace = (index: number, key: string) => {
    if (key !== "Backspace" || code[index] || index === 0) return;
    const next = [...code];
    next[index - 1] = "";
    setCode(next);
    inputRefs.current[index - 1]?.focus();
  };

  const handleJoin = async () => {
    if (!isCodeComplete || busy || joinedTrip) return;
    setJoinError(null);
    setBusy(true);
    try {
      const response = await joinTrip({ joinCode: codeString, type: mode });
      setJoinedTrip({ id: String(response.trip.id), name: response.trip.name });
    } catch (error) {
      setJoinError(
        error instanceof Error ? error.message : "Something went wrong",
      );
    } finally {
      setBusy(false);
    }
  };

  //? Show "Joined <trip>" first, then open the lobby; leaving the screen cancels it
  useEffect(() => {
    if (!joinedTrip) return;
    const timer = setTimeout(() => {
      router.replace({
        pathname: "/trip/details",
        params: { tripId: joinedTrip.id },
      });
    }, 1500);
    return () => clearTimeout(timer);
  }, [joinedTrip, router]);

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.scroll}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <AppHeader title="Join Trip" />

          <Text style={styles.stepLabel}>STEP 1 — TRIP INVITE CODE</Text>
          <View style={styles.codeRow}>
            {code.map((char, index) => (
              <TextInput
                key={index}
                ref={(ref) => {
                  inputRefs.current[index] = ref;
                }}
                style={[styles.codeBox, char !== "" && styles.codeBoxFilled]}
                value={char}
                onChangeText={(text) => handleChange(index, text)}
                onKeyPress={(event) =>
                  handleBackspace(index, event.nativeEvent.key)
                }
                maxLength={CODE_LENGTH}
                autoCapitalize="characters"
                autoCorrect={false}
              />
            ))}
          </View>

          {joinError ? (
            <Banner message={joinError} />
          ) : joinedTrip ? (
            <Banner tone="success" message={`Joined ${joinedTrip.name}`} />
          ) : (
            <Text style={styles.codeHint}>
              Enter the {CODE_LENGTH}-character code shared by your organizer.
            </Text>
          )}

          <Text style={styles.stepLabel}>STEP 2 — CHOOSE YOUR TRAVEL MODE</Text>
          <View style={styles.modeGrid}>
            {MODE_OPTIONS.map((option) => {
              const isSelected = mode === option.value;
              return (
                <Pressable
                  key={option.value}
                  style={[styles.modeCell, isSelected && styles.modeCellActive]}
                  onPress={() => setMode(option.value)}
                >
                  <View style={styles.modeIconTile}>
                    <MaterialIcons
                      name={option.icon}
                      size={18}
                      color={isSelected ? colors.secondary : colors.primary}
                    />
                  </View>
                  <View style={styles.modeText}>
                    <Text style={styles.modeLabel} numberOfLines={1}>
                      {option.label}
                    </Text>
                    <Text style={styles.modeSubtitle} numberOfLines={1}>
                      {option.subtitle}
                    </Text>
                  </View>
                  {isSelected && (
                    <View style={styles.modeCheck}>
                      <Feather
                        name="check"
                        size={12}
                        color={colors.neutral.white}
                      />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
          <View style={styles.meshBanner}>
            <Feather name="radio" size={16} color={colors.tertiary} />
            <View style={styles.meshText}>
              <Text style={styles.meshTitle}>Real-Time Telemetry Mesh</Text>
              <Text style={styles.meshBody}>
                Joins live position, speed, and next rest stop, and keeps the
                whole convoy in sync automatically.
              </Text>
            </View>
          </View>

          <Pressable
            style={styles.joinButton}
            onPress={handleJoin}
            disabled={busy || joinedTrip !== null}
          >
            <Feather name="log-in" size={16} color={colors.neutral.white} />
            <Text style={styles.joinButtonText}>
              {busy ? "Joining…" : "Join Trip & Enter Convoy"}
            </Text>
          </Pressable>

          <Text style={styles.footerText}>
            You are joining an active convoy. You can leave anytime from the
            trip dashboard.
          </Text>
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
  stepLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
    marginTop: spacing.xs,
  },
  codeRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  codeBox: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 0,
    height: 52,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.tertiaryLight,
    textAlign: "center",
    fontSize: typography.size.xl,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
  codeBoxFilled: {
    borderColor: colors.secondary,
    backgroundColor: colors.neutral.card,
  },
  codeHint: {
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
  modeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  modeCell: {
    flexGrow: 1,
    flexBasis: "46%",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.neutral.card,
    borderWidth: 1.5,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
  },
  modeCellActive: {
    backgroundColor: colors.secondaryLight,
    borderColor: colors.secondary,
  },
  modeIconTile: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.md,
    backgroundColor: colors.tertiaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  modeText: {
    flex: 1,
    gap: 1,
  },
  modeLabel: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
  modeSubtitle: {
    fontSize: 10,
    color: colors.neutral.body,
  },
  modeCheck: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: borderRadius.full,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  meshBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    backgroundColor: colors.tertiaryLight,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
  },
  meshText: {
    flex: 1,
    gap: 2,
  },
  meshTitle: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.semibold,
    color: colors.primary,
  },
  meshBody: {
    fontSize: typography.size.xs,
    color: colors.neutral.body,
  },
  joinButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    backgroundColor: colors.secondary,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.md,
  },
  joinButtonText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.white,
  },
  footerText: {
    fontSize: typography.size.xs,
    color: colors.neutral.placeholder,
    textAlign: "center",
  },
});
