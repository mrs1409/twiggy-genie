import type { Db } from "@/db/client";

// Passed to every domain function. The server sets `now`; clients never can.
// Tests pass a fixed time instead.
export type Ctx = { db: Db; now: Date };
