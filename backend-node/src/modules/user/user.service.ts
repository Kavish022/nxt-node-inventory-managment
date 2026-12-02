import { safeUserSelect, UserRepository } from "./user.repository";
import { UpdateUserProfileInput, ListUsersQuery } from "./user.validation";
import { ForbiddenError, NotFoundError } from "../../utils/apiError";
import { Prisma } from "@prisma/client";
import { prisma } from "../../config/db";
import { Permissions } from "../../constants/permissions";
import { getSocketServer } from "../../socket";

export class UserService {
  static async getProfile(userId: number) {
    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found");
    }
    return user;
  }

  static async updateProfile(userId: number, input: UpdateUserProfileInput) {
    const user = await UserRepository.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found");
    }
    return UserRepository.update(userId, input);
  }

  static async listUsers(query: ListUsersQuery) {
    return UserRepository.findManyPaginated(query);
  }

  static async updateRole(actorId: number, userId: number, roleId: number) {
    if (actorId === userId) {
      throw new ForbiddenError(
        "You cannot change your own role. Ask another administrator.",
      );
    }
    const updated = await prisma.$transaction(
      async (tx) => {
        // Serialize changes to both the administrator and target account so a
        // concurrently demoted administrator cannot keep changing other roles.
        await tx.$queryRaw`SELECT id FROM users WHERE id IN (${actorId}, ${userId}) ORDER BY id FOR UPDATE`;
        const actor = await tx.user.findFirst({
          where: { id: actorId, deletedAt: null, accountStatus: "ACTIVE" },
          include: {
            role: {
              include: { permissions: { include: { permission: true } } },
            },
          },
        });
        if (
          !actor ||
          !["SUPER_ADMIN", "ADMIN"].includes(actor.role.name) ||
          !actor.role.permissions.some(
            (item) => item.permission.key === Permissions.USERS_WRITE,
          )
        ) {
          throw new ForbiddenError(
            "Only administrators can change user roles.",
          );
        }
        const target = await tx.user.findFirst({
          where: { id: userId, deletedAt: null },
          select: safeUserSelect,
        });
        if (!target) throw new NotFoundError("User not found");
        const role = await tx.role.findUnique({ where: { id: roleId } });
        if (!role) throw new NotFoundError("Role not found");
        if (
          actor.role.name !== "SUPER_ADMIN" &&
          (target.role.name === "SUPER_ADMIN" || role.name === "SUPER_ADMIN")
        ) {
          throw new ForbiddenError(
            "Only a Super Admin can assign or change Super Admin access.",
          );
        }
        if (target.roleId === role.id) return target;
        const result = await tx.user.update({
          where: { id: userId },
          data: { roleId },
          select: safeUserSelect,
        });
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: "USER_ROLE_CHANGED",
            entityType: "USER",
            entityId: String(userId),
            metadata: { previousRole: target.role.name, newRole: role.name },
          },
        });
        return result;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    // Re-authenticate sockets so old permission-room subscriptions are dropped.
    getSocketServer()?.in(`user:${userId}`).disconnectSockets(true);
    return updated;
  }
}
