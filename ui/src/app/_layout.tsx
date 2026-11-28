import { Stack, useSegments, useRouter } from "expo-router";
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { useEffect } from "react";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";

//? Route guard — lives inside AuthProvider so it can read the auth context
function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthReady, user } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isAuthReady) return;
    const inAuth = segments[0] === "auth";
    const inProtected = segments[0] === "(tabs)" || segments[0] === "trip";

    if (!user && inProtected) {
      router.replace("/auth");
    } else if (user && !inProtected) {
      router.replace("/home");
    }
  }, [isAuthReady, user, segments]);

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
    <AuthProvider>
      <AuthGate>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
        </Stack>
      </AuthGate>
    </AuthProvider>
  );
}
