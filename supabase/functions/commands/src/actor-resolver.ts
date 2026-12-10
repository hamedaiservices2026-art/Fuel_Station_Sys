import type { ActorResolver, Credentials, ResolvedActor } from "./ports";
import type { SqlClient } from "./sql";

/** SHA-256 of a Job link token, hex. Only the hash is stored (ADR 0005). Web Crypto: Node 22 and Deno. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Resolves a Supabase session's user id to its active profile, or a Job link token to a Driver
 * actor for that one request while its carrier job is open and the link not revoked.
 */
export class SqlActorResolver implements ActorResolver {
  constructor(private readonly db: SqlClient) {}

  async resolve(credentials: Credentials): Promise<ResolvedActor | null> {
    if (credentials.kind === "session") {
      const { rows } = await this.db.query<{
        id: string;
        org_id: string;
        role: string;
        station_id: string | null;
        carrier_id: string | null;
        can_change_delivery_station: boolean;
      }>(
        "select id, org_id, role, station_id, carrier_id, can_change_delivery_station from profiles where id = $1 and active",
        [credentials.userId],
      );
      const p = rows[0];
      if (!p) return null;
      const base = { orgId: p.org_id, profileId: p.id };
      switch (p.role) {
        case "management":
          return { ...base, actor: { kind: "management", profileId: p.id } };
        case "movement_supervisor":
          return {
            ...base,
            actor: {
              kind: "movement_supervisor",
              profileId: p.id,
              canChangeDeliveryStation: p.can_change_delivery_station,
            },
          };
        case "station_supervisor":
          return {
            ...base,
            actor: {
              kind: "station_supervisor",
              profileId: p.id,
              stationId: p.station_id as string,
            },
          };
        case "dispatcher":
          return {
            ...base,
            actor: { kind: "dispatcher", profileId: p.id, carrierId: p.carrier_id as string },
          };
        case "driver":
          return {
            ...base,
            actor: {
              kind: "driver",
              via: "account",
              profileId: p.id,
              carrierId: p.carrier_id as string,
            },
          };
        default:
          return null;
      }
    }
    const { rows } = await this.db.query<{ org_id: string; request_id: string }>(
      `select l.org_id, j.request_id from job_links l join carrier_jobs j on j.id = l.carrier_job_id
       where l.token_hash = $1 and l.revoked_at is null and j.ended_at is null`,
      [await hashToken(credentials.token)],
    );
    const link = rows[0];
    return link
      ? {
          orgId: link.org_id,
          profileId: null,
          actor: { kind: "driver", via: "link", requestId: link.request_id },
        }
      : null;
  }
}
