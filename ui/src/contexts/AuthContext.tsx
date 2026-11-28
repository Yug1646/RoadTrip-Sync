//? Auth context — single /me fetch per session, shared with every consumer
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { loadToken, clearToken } from "@/services/token";
import { getCurrentUser } from "@/services/users";
import type { UserProfile } from "@/types/user";

type AuthContextType = {
  user: UserProfile | null;
  isAuthReady: boolean;
  signIn: (user: UserProfile) => void;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  isAuthReady: false,
  signIn: () => {},
  signOut: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    loadToken().then(async (token) => {
      if (token) {
        try {
          setUser(await getCurrentUser());
        } catch {
          clearToken(); // stale/expired token → treat as logged out
        }
      }
      setIsAuthReady(true);
    });
  }, []);

  const signIn = (profile: UserProfile) => setUser(profile);
  const signOut = () => {
    clearToken();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthReady, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
