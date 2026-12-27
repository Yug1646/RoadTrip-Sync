//? React & React Native
import { useEffect } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

//? Expo
import { Stack, useSegments, useRouter } from "expo-router";

//? Component & Styles
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";

//? Services
import { socket, disconnectSocket } from "@/services/socket";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";

// TODO: Route guard — lives inside AuthProvider
function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthReady, user, signOut, markSessionExpired } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isAuthReady) return;
    const inAuth = segments[0] === "auth";
    const inProtected =
      segments[0] === "(tabs)" ||
      segments[0] === "trip" ||
      segments[0] === "profile-edit";

    if (!user && inProtected) {
      router.replace("/auth");
    } else if (user && !inProtected) {
      router.replace("/home");
    }
  }, [isAuthReady, user, segments]);

  useEffect(() => {
    const handleConnectError = (error: Error) => {
      if (error.message === "Unauthorized") {
        disconnectSocket();
        markSessionExpired();
        signOut();
        router.replace("/auth");
      } else {
        console.log("SOCKET CONNECT FAILED:", error.message);
      }
    };
    socket.on("connect_error", handleConnectError);
    return () => {
      socket.off("connect_error", handleConnectError);
    };
  }, [router, signOut, markSessionExpired]);

  return <>{children}</>;
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });
  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AuthGate>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
          </Stack>
        </AuthGate>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
