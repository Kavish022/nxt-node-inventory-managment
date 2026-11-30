import { describe, expect, it, vi, beforeEach } from "vitest";
import { Request, Response, NextFunction } from "express";
const db = vi.hoisted(() => ({ $transaction: vi.fn() }));
vi.mock("../config/db", () => ({ prisma: db }));
import {
  afterInventoryCommit,
  inventoryCommand,
  inventoryTransaction,
} from "../utils/inventoryTransaction";
const tx = () => ({
  inventoryCommand: {
    findUnique: vi.fn().mockResolvedValue(null),
    create: vi.fn(),
  },
  auditLog: { create: vi.fn() },
});
describe("Inventory transaction boundary", () => {
  beforeEach(() => vi.clearAllMocks());
  it("does not publish rolled-back events and retries a serialization conflict", async () => {
    const client = tx();
    const publish = vi.fn();
    let count = 0;
    db.$transaction.mockImplementation(async (work) => {
      const value = await work(client);
      if (count++ === 0) throw { code: "P2034" };
      expect(publish).not.toHaveBeenCalled();
      return value;
    });
    const result = await inventoryTransaction(async (client) => {
      afterInventoryCommit(client, publish);
      return 42;
    });
    expect(result).toBe(42);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(db.$transaction).toHaveBeenCalledTimes(2);
    expect(db.$transaction.mock.calls[0][1].isolationLevel).toBe(
      "ReadCommitted",
    );
  });
  it("replays an original result and rejects reuse with a changed payload", async () => {
    const client = tx();
    let stored: unknown = null;
    client.inventoryCommand.findUnique.mockImplementation(async () => stored);
    client.inventoryCommand.create.mockImplementation(async ({ data }) => {
      stored = data;
    });
    db.$transaction.mockImplementation((work) => work(client));
    const work = vi.fn().mockResolvedValue({ id: 4, status: "RECEIVED" });
    const request = (body: unknown) =>
      new Promise((resolve, reject) => {
        const req = {
          get: () => "request-key-123456789",
          user: { id: 2 },
          method: "POST",
          originalUrl: "/api/v1/purchase-orders/4/receive",
          body,
        } as unknown as Request;
        inventoryCommand(
          req,
          {} as Response,
          (() =>
            inventoryTransaction(work).then(resolve, reject)) as NextFunction,
        );
      });
    await expect(request({ quantity: 2 })).resolves.toEqual({
      id: 4,
      status: "RECEIVED",
    });
    await expect(request({ quantity: 2 })).resolves.toEqual({
      id: 4,
      status: "RECEIVED",
    });
    await expect(request({ quantity: 3 })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(work).toHaveBeenCalledTimes(1);
  });
});
