//? React & React Native
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

//? Services
import { connectSocket } from "@/services/socket";
import { loadToken, clearToken } from "@/services/token";
import { getCurrentUser, savePushToken } from "@/services/users";
import { ApiError } from "@/services/api";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";

//? Types
import type { UserProfile } from "@/types/user";

type AuthContextType = {
  user: UserProfile | null;
  isAuthReady: boolean;
  sessionExpired: boolean;
  signIn: (user: UserProfile) => void;
  signOut: () => void;
  markSessionExpired: () => void;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  isAuthReady: false,
  sessionExpired: false,
  signIn: () => {},
  signOut: () => {},
  markSessionExpired: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    loadToken().then(async (token) => {
      if (token) {
        try {
          const profile = await getCurrentUser();
          setUser(profile);
          connectSocket();
        } catch (error) {
          // Only a rejected token means logged out; an unreachable server keeps it
          if (error instanceof ApiError && error.status === 401) {
            clearToken();
          }
        }
      }
      setIsAuthReady(true);
    });
  }, []);

  //? Register this device for push notifications once signed in — arrival
  //? alerts are delivered here even when the app is closed. Expo Go on
  //? Android can't do remote push; failures are logged and harmless.
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const existing = await Notifications.getPermissionsAsync();
        let status = existing.status;
        if (status !== "granted") {
          const request = await Notifications.requestPermissionsAsync();
          status = request.status;
        }
        if (status !== "granted") {
          console.log("PUSH: permission not granted — arrival alerts skipped");
          return;
        }
        const projectId = (Constants.expoConfig?.extra as Record<string, Record<string, string>> | undefined)?.eas?.projectId;
        const push = await Notifications.getExpoPushTokenAsync(
          projectId ? { projectId } : undefined,
        );
        await savePushToken(push.data);
        console.log("PUSH: registered", push.data.slice(0, 18) + "…");
      } catch (error) {
        console.log(
          "PUSH: registration unavailable here:",
          error instanceof Error ? error.message : error,
        );
      }
    })();
  }, [user?.userId]);

  const signIn = (profile: UserProfile) => {
    setSessionExpired(false);
    setUser(profile);
  };
  const signOut = () => {
    clearToken();
    setUser(null);
  };
  const markSessionExpired = () => setSessionExpired(true);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthReady,
        sessionExpired,
        signIn,
        signOut,
        markSessionExpired,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
