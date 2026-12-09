//? Auth context — single /me fetch per session, shared with every consumer
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { connectSocket } from "@/services/socket";
import { loadToken, clearToken } from "@/services/token";
import { getCurrentUser } from "@/services/users";
import { ApiError } from "@/services/api";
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
      value={{ user, isAuthReady, sessionExpired, signIn, signOut, markSessionExpired }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
