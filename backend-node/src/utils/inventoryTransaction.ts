import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { RequestHandler } from "express";
import { prisma } from "../config/db";
import { BadRequestError, ConflictError } from "./apiError";

type Command = {
  key: string;
  fingerprint: string;
  userId: number;
  action: string;
  entityType: string;
  entityId?: string;
};
const commands = new AsyncLocalStorage<Command>();
const effects = new WeakMap<object, Array<() => void>>();

// Scope keys to the authenticated user and route. The record and inventory change
// commit together; a retry with the same key returns the original result.
export const inventoryCommand: RequestHandler = (req, _res, next) => {
  const supplied = req.get("Idempotency-Key");
  if (!supplied || !/^[\w-]{16,100}$/.test(supplied)) {
    next(new BadRequestError("A valid Idempotency-Key header is required"));
    return;
  }
  const hash = (value: string) =>
    createHash("sha256").update(value).digest("hex");
  const route = req.originalUrl.split("?")[0].replace("/api/v1/", "/api/");
  const parts = route.split("/").filter(Boolean);
  commands.run(
    {
      key: hash(`${req.user!.id}:${req.method}:${route}:${supplied}`),
      fingerprint: hash(JSON.stringify(req.body)),
      userId: req.user!.id,
      action:
        parts[3] ||
        (parts[1] === "inventory"
          ? parts[2]
          : req.method === "PATCH"
            ? "edit"
            : "create"),
      entityType: parts[1],
      entityId: /^\d+$/.test(parts[2] ?? "") ? parts[2] : undefined,
    },
    next,
  );
};

export function afterInventoryCommit(
  tx: Prisma.TransactionClient,
  effect: () => void,
): void {
  const pending = effects.get(tx);
  if (!pending)
    throw new Error("Inventory writes must run inside inventoryTransaction");
  pending.push(effect);
}

export async function lockRow(
  tx: Prisma.TransactionClient,
  table:
    | "products"
    | "categories"
    | "warehouses"
    | "suppliers"
    | "customers"
    | "purchase_orders"
    | "sales_orders",
  id: number,
) {
  const name = Prisma.raw(`\`${table}\``);
  await tx.$queryRaw`SELECT id FROM ${name} WHERE id = ${id} FOR UPDATE`;
}

export async function inventoryTransaction<T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const command = commands.getStore();
  for (let attempt = 0; ; attempt++) {
    const pending: Array<() => void> = [];
    try {
      const result = await prisma.$transaction(
        async (tx) => {
          effects.set(tx, pending);
          try {
            if (command) {
              const previous = await tx.inventoryCommand.findUnique({
                where: { key: command.key },
              });
              if (previous) {
                if (previous.fingerprint !== command.fingerprint) {
                  throw new ConflictError(
                    "This request key was already used with different data",
                  );
                }
                return previous.result as T;
              }
            }
            const value = await work(tx);
            if (command) {
              await tx.inventoryCommand.create({
                data: {
                  key: command.key,
                  fingerprint: command.fingerprint,
                  result: JSON.parse(
                    JSON.stringify(value),
                  ) as Prisma.InputJsonValue,
                },
              });
              await tx.auditLog.create({
                data: {
                  userId: command.userId,
                  action: command.action,
                  entityType: command.entityType,
                  entityId:
                    command.entityId ||
                    String((value as { id?: number }).id || ""),
                  metadata: {
                    status:
                      (value as { status?: string }).status || command.action,
                  },
                },
              });
            }
            return value;
          } finally {
            effects.delete(tx);
          }
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 10000,
          timeout: 30000,
        },
      );
      pending.forEach((effect) => {
        try {
          effect();
        } catch {
          console.error("A committed inventory event could not be delivered");
        }
      });
      return result;
    } catch (error) {
      const code = (error as { code?: string }).code;
      // A concurrent first stock row or command insert can conflict too.
      const databaseCode = String(
        (error as { meta?: { code?: unknown } }).meta?.code ?? "",
      );
      if (
        attempt >= 3 ||
        (!["P2034", "P2002"].includes(code ?? "") &&
          !["1213", "1205", "9007"].includes(databaseCode))
      )
        throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 25 * (attempt + 1) + Math.random() * 50),
      );
    }
  }
}
