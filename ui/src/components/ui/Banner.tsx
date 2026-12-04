//? Banner — inline message for an action's result (red for errors, green for success)
import Feather from "@expo/vector-icons/Feather";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { borderRadius, colors, spacing, typography } from "@/constants/theme";

type BannerProps = {
  message: string;
  tone?: "error" | "success";
  style?: StyleProp<ViewStyle>;
};

const TONES = {
  error: {
    border: colors.danger,
    background: colors.dangerLight,
    text: colors.danger,
    icon: "alert-circle",
  },
  success: {
    border: colors.success,
    background: colors.successLight,
    text: colors.success,
    icon: "check-circle",
  },
} as const;

export default function Banner({ message, tone = "error", style }: BannerProps) {
  const palette = TONES[tone];
  return (
    <View
      style={[
        styles.banner,
        { borderColor: palette.border, backgroundColor: palette.background },
        style,
      ]}
    >
      <Feather name={palette.icon} size={14} color={palette.text} />
      <Text style={[styles.text, { color: palette.text }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  text: {
    flex: 1,
    fontSize: typography.size.xs,
    fontFamily: typography.fontFamily.medium,
  },
});
