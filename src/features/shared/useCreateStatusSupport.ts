import { useConnection } from "@/app/connection-context";
import type { CreateStatusObject } from "@/rpp/core/status/createStatus";
import { createStatusSupport, type CreateStatusSupport } from "@/rpp/schemas/createStatusSupport";
import { usePresetSchema } from "./presetSchema";

export type CreateStatusAvailability = CreateStatusSupport | { status: "loading" };

/** Whether the create form of the object offers statuses, per the Preset Schema in use. */
export function useCreateStatusSupport(object: CreateStatusObject): CreateStatusAvailability {
  const connection = useConnection();
  const { query } = usePresetSchema(true);
  if (connection.session && query.isPending) return { status: "loading" };
  if (query.isError || query.data?.problem !== undefined) return { status: "unknown" };
  return createStatusSupport(query.data?.document, object);
}
