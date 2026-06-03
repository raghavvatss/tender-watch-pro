"use client";

import { create } from "zustand";
import Cookies from "js-cookie";
import { authAPI } from "@/lib/api";
import { User } from "@/types";

interface AuthStore {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;

  setAuth: (user: User, token: string) => void;
  logout: () => void;
  updateUser: (updates: Partial<User>) => void;
  loadCurrentUser: () => Promise<void>;
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  token: Cookies.get("twp_token") || null,
  isAuthenticated: !!Cookies.get("twp_token"),
  isLoading: false,

  setAuth: (user, token) => {
    Cookies.set("twp_token", token, {
      expires: 7,
      sameSite: "strict",
    });

    set({
      user,
      token,
      isAuthenticated: true,
    });
  },

  logout: () => {
    Cookies.remove("twp_token");

    set({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
    });

    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
  },

  updateUser: (updates) =>
    set((state) => ({
      user: state.user ? { ...state.user, ...updates } : null,
    })),

  loadCurrentUser: async () => {
    const token = Cookies.get("twp_token");

    if (!token) {
      set({
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      });
      return;
    }

    try {
      set({ isLoading: true });

      const response = await authAPI.me();

      set({
        user: response.data,
        token,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch {
      Cookies.remove("twp_token");

      set({
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },
}));

export function useAuth() {
  const { user, token, isAuthenticated, isLoading } = useAuthStore();

  return {
    user,
    token,
    isAuthenticated,
    isLoading,
  };
}