import { useState, useEffect, useCallback, type ReactNode } from "react";
import api from "../src/api/axios";
import { AuthContext, type AuthUser } from "./useAuth";

interface HttpErrorShape {
  response?: {
    status?: number;
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("token"));
  const [loading, setLoading] = useState<boolean>(true);

  const refreshSession = useCallback(async () => {
    const storedToken = localStorage.getItem("token");
    if (!storedToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    try {
      const { data } = await api.get("/auth/session");
      setUser(data.User || data.user);
    } catch (error: unknown) {
      const status = (error as HttpErrorShape)?.response?.status;
      if (status === 401 || status === 403) {
        localStorage.removeItem("token");
        setUser(null);
        setToken(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const storedToken = localStorage.getItem("token");
      if (!storedToken) {
        if (!cancelled) {
          setUser(null);
          setToken(null);
          setLoading(false);
        }
        return;
      }

      try {
        const { data } = await api.get("/auth/session");
        if (!cancelled) {
          setUser(data.User || data.user);
        }
      } catch (error: unknown) {
        const status = (error as HttpErrorShape)?.response?.status;
        if (!cancelled && (status === 401 || status === 403)) {
          localStorage.removeItem("token");
          setUser(null);
          setToken(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (email: string, password: string, role_type: string): Promise<AuthUser> => {
    const { data } = await api.post("/auth/login", { email, password, role_type });
    localStorage.setItem("token", data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Non-fatal if network is unreachable
    }
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
  };

  const value = { user, token, loading, login, logout, refreshSession };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
