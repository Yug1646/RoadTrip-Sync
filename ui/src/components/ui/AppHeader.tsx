//? React & React Native
import { Text, View, StyleSheet } from "react-native";

//? Expo
import { Image } from "expo-image";

//? Components & Styles
import UserAvatar from "@/components/ui/UserAvatar";
import { borderRadius, colors, spacing, typography } from "@/constants/theme";

//? Types
type AppHeaderProps = {
  title: string;
};

export default function AppHeader({ title }: AppHeaderProps) {
  return (
    <View style={styles.row}>
      <View style={styles.logo}>
        <Image
          source={require("../../../assets/images/logo.png")}
          style={styles.logoImage}
          contentFit="fill"
        />
      </View>
      <Text style={styles.title}>{title}</Text>
      <UserAvatar />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  logo: {
    width: 30,
    height: 30,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.neutral.title,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  logoImage: {
    width: 24,
    height: 24,
  },
  title: {
    flex: 1,
    fontSize: typography.size.lg,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
});
