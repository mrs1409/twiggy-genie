import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connect } from "@/db/client";

// Migrations use the direct connection, not the pooled one.
const { db, close } = connect(process.env.DATABASE_URL_UNPOOLED);
await migrate(db as unknown as Parameters<typeof migrate>[0], { migrationsFolder: "drizzle" });
await close();
console.log("Migrations applied");
