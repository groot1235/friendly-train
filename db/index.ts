import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

function connect() {
  try {
    const url = new URL(process.env.DATABASE_URL?.trim() ?? "");
    if (
      !/^postgres(ql)?:$/.test(url.protocol) ||
      !url.username ||
      !url.password ||
      !url.hostname ||
      url.pathname.length < 2
    )
      throw new Error();
    const client = neon(url.href, {
      fetchOptions: {
        get signal() {
          return AbortSignal.timeout(12000);
        },
      },
    });
    return drizzle(client, { schema });
  } catch {
    throw new Error("Database connection configuration unavailable");
  }
}
type Database = ReturnType<typeof connect>;
let connection: Database | undefined;
// Lazy so static routes and build-time module discovery need no database.
export const db = new Proxy({} as Database, {
  get(_, key) {
    const instance = (connection ??= connect());
    const value = Reflect.get(instance, key);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
