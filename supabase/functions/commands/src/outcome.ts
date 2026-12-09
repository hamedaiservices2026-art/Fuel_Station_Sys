import type { Refused } from "./ports";

export const refused = (
  commandId: string | null,
  code: string,
  message: string,
  details?: unknown,
): Refused => ({
  status: "refused",
  commandId,
  code,
  message,
  ...(details === undefined ? {} : { details }),
});
