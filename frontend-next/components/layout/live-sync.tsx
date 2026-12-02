"use client";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getSocket, disconnectSocket } from "@/lib/socket";
import { useAuth } from "@/providers/auth-provider";

export function LiveSync() {
  const { user, refreshUser } = useAuth();
  const cache = useQueryClient();
  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    let stopped = false;
    let refreshing = false;
    let syncTimer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        if (!stopped) cache.invalidateQueries();
      }, 250);
    };
    const reconnect = async () => {
      if (refreshing || stopped) return;
      refreshing = true;
      try {
        await refreshUser();
        if (!stopped) void cache.invalidateQueries();
        if (!stopped) socket.connect();
      } catch {
        /* Session handling belongs to the API client. */
      } finally {
        refreshing = false;
      }
    };
    const disconnected = (reason: string) => {
      if (reason === "io server disconnect") void reconnect();
    };
    socket.on("connect", sync);
    socket.on("stock:updated", sync);
    socket.on("order:status-changed", sync);
    socket.on("notification:new", sync);
    socket.on("connect_error", reconnect);
    socket.on("disconnect", disconnected);
    socket.connect();
    return () => {
      stopped = true;
      clearTimeout(syncTimer);
      disconnectSocket();
    };
  }, [user?.id, cache, refreshUser]);
  return null;
}
