import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile, readFile, unlink, access } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const file = ".verification/database.json";
const root = new PrismaClient();
try {
  if (process.argv[2] === "remove") {
    const record = JSON.parse(await readFile(file, "utf8"));
    if (!/^flowstock_verify_[a-f0-9]{12}$/.test(record.name))
      throw new Error("Invalid verification database name");
    const url = new URL(record.url);
    const source = new URL(process.env.DATABASE_URL);
    if (
      url.hostname !== source.hostname ||
      url.pathname !== `/${record.name}` ||
      url.pathname === source.pathname
    )
      throw new Error(
        "Verification database does not match its creation record",
      );
    await root.$executeRawUnsafe(`DROP DATABASE \`${record.name}\``);
    await unlink(file);
    console.log("Removed the isolated verification database.");
  } else {
    const exists = await access(file).then(() => true, () => false);
    if (exists) throw new Error('A verification database is already recorded. Remove it before creating another.');
    const name = `flowstock_verify_${randomBytes(6).toString("hex")}`;
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = `/${name}`;
    await root.$executeRawUnsafe(`CREATE DATABASE \`${name}\``);
    await mkdir(".verification", { recursive: true });
    await writeFile(file, JSON.stringify({ name, url: url.toString() }));
    const env = {
      ...process.env,
      DATABASE_URL: url.toString(),
      NODE_ENV: "test",
    };
    const migration = spawnSync(
      process.execPath,
      ["node_modules/prisma/build/index.js", "migrate", "deploy"],
      { env, stdio: "inherit" },
    );
    if (migration.status) throw new Error("Verification migrations failed");
    console.log(
      "Created an isolated verification database and applied migrations.",
    );
  }
} finally {
  await root.$disconnect();
}
