import { Server as HttpServer } from "http";
import { Server as SocketIOServer, Socket } from "socket.io";
import { env } from "../config/env";
import { CookieNames } from "../constants/cookies";
import { verifyAccessToken } from "../utils/jwt.utils";
import { AuthRepository } from "../modules/auth/auth.repository";
import { toAuthUser } from "../modules/auth/auth.mapper";
import { Permissions } from "../constants/permissions";

let io: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = env.CORS_ORIGIN.split(",").map((o) => o.trim());

  io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    path: "/socket.io",
    allowRequest: (request, callback) =>
      callback(
        null,
        !request.headers.origin ||
          allowedOrigins.includes(request.headers.origin),
      ),
  });

  io.use(async (socket, next) => {
    try {
      const cookies = Object.fromEntries(
        (socket.handshake.headers.cookie ?? "").split(";").map((item) => {
          const separator = item.indexOf("=");
          return [
            item.slice(0, separator).trim(),
            decodeURIComponent(item.slice(separator + 1)),
          ];
        }),
      );
      const payload = verifyAccessToken(
        cookies[CookieNames.ACCESS_TOKEN] ?? "",
      );
      const user = await AuthRepository.findByIdWithRole(payload.id);
      if (!user || user.deletedAt || user.accountStatus !== "ACTIVE")
        throw new Error("Inactive account");
      socket.data.user = toAuthUser(user);
      socket.data.expiresAt =
        (payload as unknown as { exp: number }).exp * 1000;
      next();
    } catch {
      next(new Error("Authentication required"));
    }
  });

  io.on("connection", (socket: Socket) => {
    socket.join(`user:${socket.data.user.id}`);
    for (const permission of socket.data.user.permissions)
      socket.join(`permission:${permission}`);
    const expiry = setTimeout(
      () => socket.disconnect(true),
      Math.max(0, socket.data.expiresAt - Date.now()),
    );
    console.log(`🔌 WebSocket client connected: ${socket.id}`);

    // Allow clients to join specific warehouse or order rooms
    socket.on("join:warehouse", (warehouseId: number) => {
      if (
        !Number.isSafeInteger(warehouseId) ||
        warehouseId <= 0 ||
        !socket.data.user.permissions.includes(Permissions.INVENTORY_READ)
      )
        return;
      socket.join(`warehouse:${warehouseId}`);
      console.log(`Socket ${socket.id} joined warehouse:${warehouseId}`);
    });

    socket.on("leave:warehouse", (warehouseId: number) => {
      socket.leave(`warehouse:${warehouseId}`);
    });

    socket.on("disconnect", () => {
      clearTimeout(expiry);
      console.log(`🔌 WebSocket client disconnected: ${socket.id}`);
    });
  });

  return io;
}

export function getSocketServer(): SocketIOServer | null {
  return io;
}

// Real-time broadcast helpers
export function broadcastStockUpdate(data: {
  productId: number;
  warehouseId: number;
  quantity: number | string;
  type: string;
}) {
  if (io) {
    io.to(`permission:${Permissions.INVENTORY_READ}`).emit(
      "stock:updated",
      data,
    );
    io.to(`warehouse:${data.warehouseId}`).emit(
      "stock:warehouse-updated",
      data,
    );
  }
}

export function broadcastAlert(alert: {
  id: number;
  title: string;
  message: string;
  type: string;
  timestamp: string;
}) {
  if (io) {
    io.to(`permission:${Permissions.NOTIFICATIONS_READ}`).emit(
      "alert:new",
      alert,
    );
  }
}

export function broadcastOrderStatus(order: {
  type: "PURCHASE" | "SALES";
  id: number;
  orderNumber: string;
  status: string;
}) {
  if (io) {
    const permission =
      order.type === "PURCHASE"
        ? Permissions.PURCHASE_ORDERS_READ
        : Permissions.SALES_ORDERS_READ;
    io.to(`permission:${permission}`).emit("order:status-changed", {
      type: order.type,
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
    });
  }
}
