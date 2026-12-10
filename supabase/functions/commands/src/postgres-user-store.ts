import { logAndRun } from "./postgres-shift-store";
import type { CommandBase } from "./ports";
import type { SqlDatabase } from "./sql";
import type { NewProfile, UserStore } from "./user-commands";

/** Supabase Auth's admin calls: they need the service role key, which only the gateway holds. */
export interface AuthAdmin {
  /** The new user's id, or null when the email is already registered. */
  createUser(email: string, password: string): Promise<string | null>;
  deleteUser(userId: string): Promise<void>;
  setPassword(userId: string, password: string): Promise<void>;
}

/** AuthAdmin over Supabase Auth's REST admin API. */
export function supabaseAuthAdmin(url: string, serviceKey: string): AuthAdmin {
  const call = (path: string, method: string, body?: unknown) =>
    fetch(`${url}/auth/v1/admin/users${path}`, {
      method,
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        "content-type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  const fail = async (res: Response) => {
    throw new Error(`Supabase Auth ${res.status}: ${await res.text()}`);
  };
  return {
    async createUser(email, password) {
      const res = await call("", "POST", { email, password, email_confirm: true });
      if (res.status === 422) return null; // email_exists
      if (!res.ok) await fail(res);
      return ((await res.json()) as { id: string }).id;
    },
    async deleteUser(userId) {
      const res = await call(`/${userId}`, "DELETE");
      if (!res.ok && res.status !== 404) await fail(res);
    },
    async setPassword(userId, password) {
      const res = await call(`/${userId}`, "PUT", { password });
      if (!res.ok) await fail(res);
    },
  };
}

/** Profiles in Postgres, accounts in Supabase Auth. */
export class PostgresUserStore implements UserStore {
  constructor(
    private readonly db: SqlDatabase,
    private readonly auth: AuthAdmin,
  ) {}

  private async exists(sql: string, params: unknown[]) {
    const { rows } = await this.db.query(sql, params);
    return rows.length > 0;
  }
  codeTaken(orgId: string, code: string) {
    return this.exists("select 1 from profiles where org_id = $1 and upper(code) = upper($2)", [
      orgId,
      code,
    ]);
  }
  stationExists(orgId: string, stationId: string) {
    return this.exists("select 1 from stations where org_id = $1 and id = $2", [orgId, stationId]);
  }
  carrierExists(orgId: string, carrierId: string) {
    return this.exists("select 1 from carriers where org_id = $1 and id = $2", [orgId, carrierId]);
  }
  profileExists(orgId: string, profileId: string) {
    return this.exists("select 1 from profiles where org_id = $1 and id = $2", [orgId, profileId]);
  }
  createAccount(email: string, password: string) {
    return this.auth.createUser(email, password);
  }
  deleteAccount(userId: string) {
    return this.auth.deleteUser(userId);
  }
  setPassword(userId: string, password: string) {
    return this.auth.setPassword(userId, password);
  }
  commitProfile(write: CommandBase & { profile: NewProfile }) {
    const p = write.profile;
    return logAndRun(this.db, write, async (tx) => {
      await tx.query(
        `insert into profiles (id, org_id, code, full_name, role, station_id, carrier_id, phone)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [p.id, write.orgId, p.code, p.fullName, p.role, p.stationId, p.carrierId, p.phone],
      );
    });
  }
  logCommand(write: CommandBase) {
    return logAndRun(this.db, write, async () => {});
  }
  async driverOf(orgId: string, profileId: string) {
    const { rows } = await this.db.query<{ carrierId: string; active: boolean }>(
      `select carrier_id as "carrierId", active from profiles
       where org_id = $1 and id = $2 and role = 'driver'`,
      [orgId, profileId],
    );
    return rows[0] ?? null;
  }
  hasOpenJob(orgId: string, profileId: string) {
    return this.exists(
      `select 1 from carrier_jobs where org_id = $1 and driver_id = $2
         and ended_at is null and delivered_at is null`,
      [orgId, profileId],
    );
  }
  retire(write: CommandBase & { profileId: string }) {
    return logAndRun(this.db, write, async (tx) => {
      await tx.query("update profiles set active = false, updated_at = now() where id = $1", [
        write.profileId,
      ]);
    });
  }
}
