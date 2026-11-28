/*
  TODO: Replace placeholder logo mark and initials avatar with real assets
*/
import { colors, borderRadius, spacing, typography } from "@/constants/theme";
import Feather from "@expo/vector-icons/Feather";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Tabs } from "expo-router";
import { Image } from "expo-image";
import { Text, View, StyleSheet } from "react-native";
import { useAuth } from "@/contexts/AuthContext";

function HeaderTitle({ title }: { title: string }) {
  return (
    <View style={styles.headerTitleRow}>
      <View style={styles.logoMark}>
        <Image
          source={require("../../../assets/images/appLogo.png")}
          style={styles.logoImage}
          contentFit="fill"
        />
      </View>
      <Text style={styles.headerTitleText}>{title}</Text>
    </View>
  );
}

function UserAvatar() {
  const { user } = useAuth();
  return (
    <View style={styles.avatar}>
      <Text style={styles.avatarText}>
        {user ? user.username.charAt(0) : "?"}
      </Text>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerRightContainerStyle: { paddingRight: spacing.md },
        tabBarActiveTintColor: colors.secondary,
        tabBarInactiveTintColor: colors.neutral.placeholder,
        tabBarStyle: { backgroundColor: colors.neutral.card, height: 60 },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          headerTitle: () => <HeaderTitle title="Home" />,
          headerRight: () => <UserAvatar />,
          tabBarIcon: ({ color, size }) => (
            <Feather name="compass" size={size} color={typeof color === "string" ? color : colors.primary} />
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
            <MaterialIcons name="alt-route" size={size} color={typeof color === "string" ? color : colors.primary} />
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
            <Feather name="user" size={size} color={typeof color === "string" ? color : colors.primary} />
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
    width: 28,
    height: 28,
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
