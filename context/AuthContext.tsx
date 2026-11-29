import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import api from "../src/api/axios";

const AuthContext = createContext<any>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<any>(null);
    const [token, setToken] = useState<string | null>(localStorage.getItem("token"));
    const [loading, setLoading] = useState<true | false>(true);

    const refreshSession = async () => {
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
        } catch (error: any) {
            const status = error?.response?.status;
            // Only clear token if explicitly rejected by server (expired, invalid, deactivated)
            if (status === 401 || status === 403) {
                localStorage.removeItem("token");
                setUser(null);
                setToken(null);
            }
            // If temporary network loss, timeout, or 502/503/504, preserve stored token
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        refreshSession();
    }, []);

    const login = async (email: string, password: string, role_type: string) => {
        const { data } = await api.post("/auth/login", { email, password, role_type });
        localStorage.setItem("token", data.token);
        setToken(data.token);
        setUser(data.user);
        return data.user;
    };

    const logout = async () => {
        try {
            await api.post("/auth/logout");
        } catch (e) {
            // Non-fatal if network is unreachable
        }
        localStorage.removeItem("token");
        setToken(null);
        setUser(null);
    };

    const value = { user, token, loading, login, logout, refreshSession };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used within AuthProvider");
    return ctx;
}