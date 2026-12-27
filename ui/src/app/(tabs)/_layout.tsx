//? React & React Native
import { Text, View, StyleSheet } from "react-native";

//? Expo
import { Tabs } from "expo-router";
import { Image } from "expo-image";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

//? Components & Styles
import UserAvatar from "@/components/ui/UserAvatar";
import Feather from "@expo/vector-icons/Feather";
import { colors, borderRadius, spacing, typography } from "@/constants/theme";

function HeaderTitle({ title }: { title: string }) {
  return (
    <View style={styles.headerTitleRow}>
      <View style={styles.logoMark}>
        <Image
          source={require("../../../assets/images/logo.png")}
          style={styles.logoImage}
          contentFit="fill"
        />
      </View>
      <Text style={styles.headerTitleText}>{title}</Text>
    </View>
  );
}

export default function TabLayout() {
  //? Android 3-button nav draws over the tab bar in edge-to-edge mode —
  //? lift the bar above the system buttons with the bottom inset
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerRightContainerStyle: { paddingRight: spacing.md },
        tabBarActiveTintColor: colors.secondary,
        tabBarInactiveTintColor: colors.neutral.placeholder,
        tabBarStyle: {
          backgroundColor: colors.neutral.card,
          height: 60 + insets.bottom,
          paddingBottom: insets.bottom,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          headerTitle: () => <HeaderTitle title="Home" />,
          headerRight: () => <UserAvatar />,
          tabBarIcon: ({ color, size }) => (
            <Feather
              name="compass"
              size={size}
              color={typeof color === "string" ? color : colors.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="trips"
        options={{
          title: "Trips",
          headerTitle: () => <HeaderTitle title="Trips" />,
          headerRight: () => <UserAvatar />,
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons
              name="alt-route"
              size={size}
              color={typeof color === "string" ? color : colors.primary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          headerTitle: () => <HeaderTitle title="Profile" />,
          headerRight: () => <UserAvatar />,
          tabBarIcon: ({ color, size }) => (
            <Feather
              name="user"
              size={size}
              color={typeof color === "string" ? color : colors.primary}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  logoMark: {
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
  headerTitleText: {
    fontSize: typography.size.lg,
    fontFamily: typography.fontFamily.bold,
    color: colors.primary,
  },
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
