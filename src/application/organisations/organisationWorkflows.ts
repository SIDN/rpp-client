import { type ObjectUpdate, fullUpdateOptions } from "@/application/updates/objectUpdate";
import { t } from "@/i18n";
import type { Organisation, OrganisationUpdate, User, UserUpdate } from "@/rpp/core/types/objects";
import type { PatchOperation } from "@/rpp/operations/patch";
import { invalidRequest } from "@/rpp/operations/paths";
import type { RppClient } from "@/rpp/operations/RppClient";
import type { OperationSuccess } from "@/rpp/operations/types";
import type { QueryResults } from "@/rpp/query/queryObject";
import { childrenQuery } from "./childOrganisations";
import { createBody as organisationBody, parseOrganisationId, userLinksOf, type CreateOrganisationInput } from "./organisationData";
import { createBody as userBody, parseUserId, type CreateUserInput } from "./userData";

export interface Signal {
  signal?: AbortSignal;
}

export interface RemoveOrganisationOptions extends Signal {
  /** Delete the users of the organisation first. Without it, an organisation that still has users is not deleted. */
  deleteUsers?: boolean;
  /** Called for each user once the registry has deleted it, so that a stop halfway is visible. */
  onUserDeleted?(userId: string): void;
}

export interface RemovedOrganisation {
  deletedUsers: string[];
}

export type OrganisationWorkflows = ReturnType<typeof createOrganisationWorkflows>;

/** The registrar workflows on organisations and their users, as use cases over the protocol client. */
export function createOrganisationWorkflows(client: RppClient) {
  const { organisations } = client;
  // A user is only ever reached through its organisation, and its identifier only means something within it.
  const usersOf = (organisationId: string) => client.users(parseOrganisationId(organisationId));

  return {
    async info(id: string, options: Signal = {}): Promise<OperationSuccess<Organisation>> {
      return organisations.read(parseOrganisationId(id), options);
    },

    /** The first page of the organisations whose parent is `parentId`, found with the optional `query` operation. */
    async children(parentId: string, options: Signal = {}): Promise<OperationSuccess<QueryResults<Organisation>>> {
      return organisations.query(childrenQuery(parseOrganisationId(parentId)), options);
    },

    async create(input: CreateOrganisationInput, options: Signal = {}): Promise<OperationSuccess<Organisation>> {
      return organisations.create(organisationBody(input), options);
    },

    /** Partial update: only what the operations name changes (json §5.2). */
    async change(id: string, operations: readonly PatchOperation[], options: Signal = {}): Promise<OperationSuccess<Organisation>> {
      return organisations.patch(parseOrganisationId(id), operations, options);
    },

    /** A partial update (PATCH, json §5.2) or a full update (PUT with the whole update view, json §5.1). */
    async update(id: string, update: ObjectUpdate, options: Signal = {}): Promise<OperationSuccess<Organisation>> {
      const organisationId = parseOrganisationId(id);
      return update.mode === "full"
        ? organisations.replace(organisationId, update.body as OrganisationUpdate, fullUpdateOptions(update, options))
        : organisations.patch(organisationId, update.operations, options);
    },

    /**
     * Deletes an organisation. The organisation is read again first, so that users added since it was last looked at are
     * seen: with users and without `deleteUsers` nothing is deleted. With it, the users go first, one at a time, and the
     * organisation is left alone when one of them cannot be deleted.
     */
    async remove(id: string, options: RemoveOrganisationOptions = {}): Promise<OperationSuccess<RemovedOrganisation>> {
      const organisationId = parseOrganisationId(id);
      const { signal } = options;
      const users = userLinksOf((await organisations.read(organisationId, { signal })).data).map((user) => user.id);
      if (users.length > 0 && !options.deleteUsers) {
        throw invalidRequest(
          users.length === 1
            ? t("organisations.validation.organisationHasUsers.one", { count: users.length, users: users.join(", ") })
            : t("organisations.validation.organisationHasUsers.other", { count: users.length, users: users.join(", ") }),
        );
      }
      const deletedUsers: string[] = [];
      for (const userId of users) {
        await usersOf(organisationId).delete(userId, { signal });
        deletedUsers.push(userId);
        options.onUserDeleted?.(userId);
      }
      const result = await organisations.delete(organisationId, { signal });
      return { data: { deletedUsers }, meta: result.meta };
    },

    users: {
      async info(organisationId: string, userId: string, options: Signal = {}): Promise<OperationSuccess<User>> {
        return usersOf(organisationId).read(parseUserId(userId), options);
      },

      /** Creates the user in the organisation; the same identifier may exist in another organisation. */
      async create(organisationId: string, input: CreateUserInput, options: Signal = {}): Promise<OperationSuccess<User>> {
        return usersOf(organisationId).create(userBody(input), options);
      },

      async change(organisationId: string, userId: string, operations: readonly PatchOperation[], options: Signal = {}): Promise<OperationSuccess<User>> {
        return usersOf(organisationId).patch(parseUserId(userId), operations, options);
      },
      /** A partial update (PATCH, json §5.2) or a full update (PUT with the whole update view, json §5.1). */
      async update(organisationId: string, userId: string, update: ObjectUpdate, options: Signal = {}): Promise<OperationSuccess<User>> {
        const users = usersOf(organisationId);
        const id = parseUserId(userId);
        return update.mode === "full" ? users.replace(id, update.body as UserUpdate, fullUpdateOptions(update, options)) : users.patch(id, update.operations, options);
      },

      async remove(organisationId: string, userId: string, options: Signal = {}): Promise<OperationSuccess<unknown>> {
        return usersOf(organisationId).delete(parseUserId(userId), options);
      },
    },
  };
}
