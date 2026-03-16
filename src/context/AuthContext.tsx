import { createContext, useContext, useState, useEffect, ReactNode } from "react";

export type UserRole = "admin" | "user";

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  isVip?: boolean;
  vipExpiry?: string | null;
  avatar?: string;
  createdAt: string;
}

interface AuthContextType {
  user: AuthUser | null;
  isAdmin: boolean;
  isVip: boolean;
  isLoggedIn: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  register: (username: string, email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  updateProfile: (data: Partial<AuthUser>) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const API_BASE = (() => {
  if (typeof window !== "undefined" && window.location.port !== "5173") return "";
  return "http://localhost:3001";
})();

function checkVipValid(user: AuthUser | null): boolean {
  if (!user) return false;
  if (user.role === "admin") return true; // Admin her zaman VIP
  if (!user.isVip) return false;
  if (!user.vipExpiry) return user.isVip; // Bitiş tarihi yoksa süresiz
  return new Date(user.vipExpiry) > new Date();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("streamflix_auth");
      if (saved) {
        const parsed: AuthUser = JSON.parse(saved);
        // VIP süresi dolmuş mu kontrol et
        if (parsed.isVip && parsed.vipExpiry && new Date(parsed.vipExpiry) < new Date()) {
          parsed.isVip = false;
          parsed.vipExpiry = null;
          localStorage.setItem("streamflix_auth", JSON.stringify(parsed));
        }
        setUser(parsed);
      }
    } catch {}
    setLoading(false);
  }, []);

  // VIP süresi kontrolü — her dakika
  useEffect(() => {
    const interval = setInterval(() => {
      setUser(prev => {
        if (!prev) return prev;
        if (prev.isVip && prev.vipExpiry && new Date(prev.vipExpiry) < new Date()) {
          const updated = { ...prev, isVip: false, vipExpiry: null };
          localStorage.setItem("streamflix_auth", JSON.stringify(updated));
          return updated;
        }
        return prev;
      });
    }, 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) return { success: false, error: data.error || "Giriş başarısız" };
      setUser(data.user);
      localStorage.setItem("streamflix_auth", JSON.stringify(data.user));
      return { success: true };
    } catch {
      return { success: false, error: "Sunucuya bağlanılamadı" };
    }
  };

  const register = async (username: string, email: string, password: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, email, password }),
      });
      const data = await res.json();
      if (!res.ok) return { success: false, error: data.error || "Kayıt başarısız" };
      setUser(data.user);
      localStorage.setItem("streamflix_auth", JSON.stringify(data.user));
      return { success: true };
    } catch {
      return { success: false, error: "Sunucuya bağlanılamadı" };
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem("streamflix_auth");
  };

  const updateProfile = (data: Partial<AuthUser>) => {
    if (!user) return;
    const updated = { ...user, ...data };
    setUser(updated);
    localStorage.setItem("streamflix_auth", JSON.stringify(updated));
  };

  const refreshUser = async () => {
    if (!user) return;
    try {
      const res = await fetch(`${API_BASE}/api/auth/users`);
      const users: AuthUser[] = await res.json();
      const fresh = users.find(u => u.id === user.id);
      if (fresh) {
        const updated = { ...user, ...fresh };
        setUser(updated);
        localStorage.setItem("streamflix_auth", JSON.stringify(updated));
      }
    } catch {}
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAdmin: user?.role === "admin",
      isVip: checkVipValid(user),
      isLoggedIn: !!user,
      loading,
      login,
      register,
      logout,
      updateProfile,
      refreshUser,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
