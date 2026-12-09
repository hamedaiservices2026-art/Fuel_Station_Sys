import type pg from "pg";
import type { SqlClient, SqlDatabase } from "@okten/gateway";

/** node-postgres as the gateway's SqlDatabase. */
export function pgDatabase(pool: pg.Pool): SqlDatabase {
  return {
    query: (sql, params) => pool.query(sql, params) as never,
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const tx: SqlClient = { query: (sql, params) => client.query(sql, params) as never };
        const result = await fn(tx);
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
