"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import { roleLabel } from "@/lib/roles";
import { RoleName, PaginatedResponse } from "@/types";
import { UserAvatar } from "@/components/account/user-avatar";
import {
  ErrorMessage,
  Field,
  Modal,
  Pagination,
  RowAction,
  buttonClass,
  inputClass,
  panelClass,
  secondaryClass,
} from "@/components/workspace/ui";

type Role = { id: number; name: RoleName; description: string | null };
type ManagedUser = {
  id: number;
  name: string;
  email: string;
  avatarUrl: string | null;
  roleId: number;
  role: Role;
  accountStatus: string;
  lastLoginAt: string | null;
};

export default function UsersPage() {
  const { user, hasPermission } = useAuth();
  const cache = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [roleId, setRoleId] = useState("");
  const [notice, setNotice] = useState("");
  const canWrite =
    hasPermission("users:write") &&
    ["SUPER_ADMIN", "ADMIN"].includes(user?.role || "");
  const users = useQuery({
    queryKey: ["admin-users", page, search],
    enabled: hasPermission("users:read"),
    queryFn: async () =>
      (
        await apiClient.get<PaginatedResponse<ManagedUser>>("/users", {
          params: { page, limit: 10, search },
        })
      ).data.data,
  });
  const roles = useQuery({
    queryKey: ["admin-roles"],
    enabled: canWrite,
    queryFn: async () =>
      (await apiClient.get("/users/roles")).data.data as Role[],
  });
  const updateRole = useMutation({
    mutationFn: ({ id, roleId }: { id: number; roleId: number }) =>
      apiClient.patch(`/users/${id}/role`, { roleId }),
    onSuccess: async (response) => {
      setNotice(
        `${response.data.data.name} now has the ${roleLabel(response.data.data.role.name)} role.`,
      );
      setEditing(null);
      await cache.invalidateQueries({ queryKey: ["admin-users"] });
    },
  });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Users & roles</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Review workspace accounts and manage their access. New registrations
          start as read-only Viewers.
        </p>
      </div>
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        >
          {notice}
        </p>
      )}
      <div className={`${panelClass} space-y-4`}>
        <div className="max-w-md">
          <Field label="Search users">
            <input
              className={inputClass}
              placeholder="Search by name or email"
              maxLength={120}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </Field>
        </div>
        <ErrorMessage error={users.error} />
        {users.isError && (
          <button
            className={secondaryClass}
            onClick={() => void users.refetch()}
          >
            Retry users
          </button>
        )}
        {users.isPending ? (
          <p role="status" className="text-sm text-slate-500">
            Loading users...
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                  <th className="p-3">User</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Last sign-in</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.data?.items.map((account) => {
                  const self = account.id === user?.id;
                  const protectedSuperAdmin =
                    account.role.name === "SUPER_ADMIN" &&
                    user?.role !== "SUPER_ADMIN";
                  return (
                    <tr
                      key={account.id}
                      className="border-b border-slate-100 dark:border-slate-800"
                    >
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={account.name}
                            avatarUrl={account.avatarUrl}
                            className="h-9 w-9 text-xs"
                          />
                          <div>
                            <p className="font-semibold">
                              {account.name}
                              {self ? " (you)" : ""}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {account.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <span className="whitespace-nowrap rounded-md bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
                          {roleLabel(account.role.name)}
                        </span>
                      </td>
                      <td className="p-3">
                        {roleLabel(account.accountStatus)}
                      </td>
                      <td className="whitespace-nowrap p-3 text-slate-500 dark:text-slate-400">
                        {account.lastLoginAt
                          ? new Date(account.lastLoginAt).toLocaleDateString()
                          : "Never"}
                      </td>
                      <td className="p-3">
                        {canWrite && !self && !protectedSuperAdmin ? (
                          <RowAction
                            action="edit"
                            aria-label={`Change role for ${account.name}`}
                            onClick={() => {
                              setEditing(account);
                              setRoleId(String(account.roleId));
                              updateRole.reset();
                            }}
                          >
                            Change role
                          </RowAction>
                        ) : (
                          <span className="text-xs text-slate-500">
                            {self
                              ? "Your account"
                              : protectedSuperAdmin
                                ? "Super Admin protected"
                                : "Read only"}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!users.data?.items.length && !users.isError && (
              <p className="p-6 text-center text-sm text-slate-500">
                No users found.
              </p>
            )}
          </div>
        )}
        {users.data && (
          <Pagination
            page={page}
            totalPages={users.data.pagination.totalPages}
            totalItems={users.data.pagination.totalItems}
            onPage={setPage}
          />
        )}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Your own role is protected. Super Admin access can only be managed by
        another Super Admin. Role changes are recorded in the audit log.
      </p>
      {editing && (
        <Modal
          title={`Change role for ${editing.name}`}
          onClose={() => {
            if (!updateRole.isPending) setEditing(null);
          }}
        >
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (roleId && !updateRole.isPending)
                updateRole.mutate({ id: editing.id, roleId: Number(roleId) });
            }}
          >
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {editing.email}
            </p>
            <Field label="Assigned role" required>
              <select
                className={inputClass}
                required
                value={roleId}
                disabled={roles.isPending || updateRole.isPending}
                onChange={(event) => setRoleId(event.target.value)}
              >
                {roles.data?.map((role) => (
                  <option key={role.id} value={role.id}>
                    {roleLabel(role.name)}
                  </option>
                ))}
              </select>
            </Field>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {
                roles.data?.find((role) => role.id === Number(roleId))
                  ?.description
              }
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Access changes apply to API requests immediately. Active
              live-update connections will reconnect with the new permissions.
            </p>
            <ErrorMessage error={roles.error || updateRole.error} />
            {roles.isError && (
              <button
                type="button"
                className={secondaryClass}
                onClick={() => void roles.refetch()}
              >
                Retry roles
              </button>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className={secondaryClass}
                disabled={updateRole.isPending}
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button
                className={buttonClass}
                disabled={
                  roles.isPending ||
                  roles.isError ||
                  updateRole.isPending ||
                  !roleId ||
                  Number(roleId) === editing.roleId
                }
              >
                {updateRole.isPending ? "Saving..." : "Save role"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
