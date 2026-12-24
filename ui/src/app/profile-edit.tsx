//? Edit Profile — username + email via PATCH /api/users/me
import { useState } from "react";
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
import { useRouter } from "expo-router";
import Feather from "@expo/vector-icons/Feather";

//? Components & Styles
import {
  borderRadius,
  colors,
  globalStyles,
  spacing,
  typography,
} from "@/constants/theme";
import Banner from "@/components/ui/Banner";

//? Services
import { updateCurrentUser } from "@/services/users";
import { useAuth } from "@/contexts/AuthContext";

export default function ProfileEditScreen() {
  const { user, signIn } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setError(null);
    if (username.trim().length < 3) {
      setError("Username must be at least 3 letters");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setError("Enter a valid email address");
      return;
    }
    setSaving(true);
    try {
      const updated = await updateCurrentUser({
        username: username.trim(),
        email: email.trim(),
      });
      signIn(updated);
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable style={styles.backRow} onPress={() => router.back()}>
            <Feather name="arrow-left" size={18} color={colors.primary} />
            <Text style={styles.backTitle}>Edit Profile</Text>
          </Pressable>

          {error && <Banner message={error} />}

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>USERNAME</Text>
            <TextInput
              value={username}
              onChangeText={(text) =>
                setUsername(
                  text
                    .replace(/[^a-zA-Z ]/g, "")
                    .replace(/\s+/g, " ")
                    .replace(/^ /, ""),
                )
              }
              placeholder="e.g. Tony Stark"
              placeholderTextColor={colors.neutral.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              style={styles.input}
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>EMAIL</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.neutral.placeholder}
              keyboardType="email-address"
              autoCapitalize="none"
              style={styles.input}
            />
          </View>

          <Pressable
            style={[globalStyles.primaryButton, saving && styles.savingButton]}
            onPress={handleSave}
            disabled={saving}
          >
            <Text style={globalStyles.primaryButtonText}>
              {saving ? "Saving…" : "Save Changes"}
            </Text>
          </Pressable>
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
  flex: {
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
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  backTitle: {
    fontSize: typography.size.md,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
  fieldBlock: {
    gap: spacing.xs,
  },
  fieldLabel: {
    fontSize: typography.size.xs,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.body,
  },
  input: {
    backgroundColor: colors.neutral.card,
    borderWidth: 1,
    borderColor: colors.neutral.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.size.sm,
    color: colors.primary,
  },
  savingButton: {
    opacity: 0.6,
  },
});
