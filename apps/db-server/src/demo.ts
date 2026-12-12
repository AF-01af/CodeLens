// A fresh, loopback-only classroom for rehearsals. The everyday database stays separate.
import EmbeddedPostgres from "embedded-postgres";
import { Client } from "pg";
import { applyMigrations } from "@project/db/migrate";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";

async function freePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  await new Promise<void>(resolve => server.close(() => resolve()));
  if (!address || typeof address === "string") throw new Error("Could not reserve a local database port.");
  return address.port;
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("The presentation demo runs in development only.");
  const port = await freePort();
  const dir = await mkdtemp(join(tmpdir(), "codelens-demo-"));
  const password = randomBytes(20).toString("hex");
  const database = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password, port, persistent: false,
    postgresFlags: ["-c","listen_addresses=127.0.0.1"], onLog: () => {} });
  const url = "postgresql://postgres:" + password + "@127.0.0.1:" + port + "/postgres";
  const env = { ...process.env, NODE_ENV:"development", DATABASE_URL: url, PGLITE_DATA_DIR: "", DEV_USER_ID: "", AUTH_SECRET: randomBytes(32).toString("hex") };
  let child: ChildProcess | undefined;
  let stopping = false;
  const stop = () => { stopping = true; child?.kill("SIGTERM"); };
  process.on("SIGINT", stop); process.on("SIGTERM", stop);
  async function command(args: string[]) {
    if (stopping) return;
    child = spawn("pnpm",args,{ stdio:"inherit",env });
    const [code] = await once(child,"exit");
    child = undefined;
    if (code !== 0 && !stopping) throw new Error("Demo command failed. Check the output above.");
  }
  let started = false;
  try {
    await database.initialise();
    await database.start(); started = true;
    const client = new Client({ connectionString:url });
    await client.connect();
    try { await applyMigrations({ exec: async sql => void await client.query(sql), query: (sql,params) => client.query(sql,params) }); }
    finally { await client.end(); }
    await command(["--filter","@project/migrate","seed"]);
    if (!stopping) console.log("Open http://localhost:3100 · prof, student-a, student-b · password 123. This demo starts fresh each run.");
    await command(["--filter","@project/web","exec","next","dev","--hostname","127.0.0.1","--port","3100"]);
  } finally {
    if (started) await database.stop();
    await rm(dir,{ recursive:true, force:true });
    process.off("SIGINT",stop); process.off("SIGTERM",stop);
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Demo could not start."); process.exitCode = 1; });

