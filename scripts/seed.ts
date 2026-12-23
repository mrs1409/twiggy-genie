import { connect } from "@/db/client";
import { seed } from "@/db/seed";

const { db, close } = connect(process.env.DATABASE_URL);
console.log("Seeded", await seed(db));
await close();
