//? Dynamic user avatar — shows the logged-in user's initial, taps to Profile
import { Pressable, Text, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "@/contexts/AuthContext";
import { borderRadius, colors, typography } from "@/constants/theme";

export default function UserAvatar() {
  const { user } = useAuth();
  const router = useRouter();

  return (
    <Pressable onPress={() => router.navigate("/profile")} style={styles.avatar}>
      <Text style={styles.avatarText}>
        {user ? user.username.charAt(0) : "?"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 34,
    height: 34,
    borderRadius: borderRadius.full,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: typography.size.sm,
    fontFamily: typography.fontFamily.bold,
    color: colors.neutral.white,
  },
});
