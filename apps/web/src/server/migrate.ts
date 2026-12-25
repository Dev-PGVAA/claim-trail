import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required. Start PostgreSQL with `bun run db:up` and copy .env.example to .env.local.");
const connection = new URL(process.env.DATABASE_URL);
const pool = new Pool({ connectionString: process.env.DATABASE_URL, password: decodeURIComponent(connection.password) });
await pool.query(await readFile(resolve(process.cwd(), "../../infra/migrations/001_initial.sql"), "utf8"));
await pool.end();
console.log("Database migration complete.");
