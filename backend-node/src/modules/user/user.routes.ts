import { Router } from "express";
import { UserController } from "./user.controller";
import {
  authenticate,
  requirePermission,
} from "../../middlewares/auth.middleware";
import { Permissions } from "../../constants/permissions";
import { idParamSchema } from "../../validators/common";
import { asyncHandler } from "../../utils/asyncHandler";
import { ApiResponse } from "../../utils/apiResponse";
import { UserService } from "./user.service";
import { UserRepository } from "./user.repository";
import { validate } from "../../middlewares/validate.middleware";
import {
  updateUserProfileSchema,
  listUsersQuerySchema,
  updateUserRoleSchema,
} from "./user.validation";

const router = Router();

// Authenticated user profile routes
router.get("/me", authenticate, UserController.getMe);
router.patch(
  "/me",
  authenticate,
  validate({ body: updateUserProfileSchema }),
  UserController.updateMe,
);

// Search / list users for assigning tasks
router.get(
  "/roles",
  authenticate,
  requirePermission(Permissions.USERS_WRITE),
  asyncHandler(async (req, res) => {
    ApiResponse.send(res, {
      data: await UserRepository.listRoles(req.user!.role === "SUPER_ADMIN"),
    });
  }),
);

router.patch(
  "/:id/role",
  authenticate,
  requirePermission(Permissions.USERS_WRITE),
  validate({ params: idParamSchema, body: updateUserRoleSchema }),
  asyncHandler(async (req, res) => {
    ApiResponse.send(res, {
      message: "User role updated successfully",
      data: await UserService.updateRole(
        req.user!.id,
        Number(req.params.id),
        req.body.roleId,
      ),
    });
  }),
);

router.get(
  "/",
  authenticate,
  requirePermission(Permissions.USERS_READ),
  validate({ query: listUsersQuerySchema }),
  UserController.listUsers,
);

export const userRoutes = router;
