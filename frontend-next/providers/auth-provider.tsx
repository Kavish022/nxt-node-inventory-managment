"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { User } from "@/types";
import { useQueryClient } from "@tanstack/react-query";
import { disconnectSocket } from "@/lib/socket";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  const cache = useQueryClient();
  const sessionVersion = useRef(0);
  const refreshUser = useCallback(async () => {
    const response = await apiClient.get("/auth/me");
    setUser(response.data.data);
  }, []);

  useEffect(() => {
    async function loadUser() {
      const version = sessionVersion.current;
      try {
        // Reads from HttpOnly cookie automatically via withCredentials: true
        const res = await apiClient.get("/auth/me");
        if (version === sessionVersion.current) setUser(res.data.data);
      } catch {
        if (version === sessionVersion.current) setUser(null);
      } finally {
        setIsLoading(false);
      }
    }

    loadUser();
  }, []);

  useEffect(() => {
    const publicPage = ["/login", "/forgot-password", "/reset-password"].some(
      (path) => pathname.startsWith(path),
    );
    if (!isLoading && !user && !publicPage) router.replace("/login");
  }, [pathname, isLoading, user, router]);

  const login = async (email: string, password: string) => {
    sessionVersion.current++;
    // Backend issues HttpOnly, Secure, SameSite=None cookies directly
    const res = await apiClient.post("/auth/login", { email, password });
    await cache.cancelQueries();
    cache.clear();
    setUser(res.data.data.user);
    router.push("/dashboard");
  };

  const register = async (name: string, email: string, password: string) => {
    sessionVersion.current++;
    // Backend issues HttpOnly, Secure, SameSite=None cookies directly
    const res = await apiClient.post("/auth/register", {
      name,
      email,
      password,
    });
    await cache.cancelQueries();
    cache.clear();
    setUser(res.data.data.user);
    router.push("/dashboard");
  };

  const logout = async () => {
    sessionVersion.current++;
    try {
      // Backend revokes refresh token in database and expires the HttpOnly cookies
      await apiClient.post("/auth/logout");
    } finally {
      disconnectSocket();
      await cache.cancelQueries();
      cache.clear();
      setUser(null);
      router.push("/login");
    }
  };

  const hasPermission = (permission: string): boolean => {
    if (!user) return false;
    if (user.role === "SUPER_ADMIN") return true;
    return user.permissions.includes(permission);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        register,
        logout,
        hasPermission,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
