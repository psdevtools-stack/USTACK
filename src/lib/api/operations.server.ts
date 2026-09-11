import { queryOne } from "../db/index.server";

export async function assertOperationsOpen(): Promise<void> {
  const state = await queryOne<{ operations_frozen: boolean }>(
    `SELECT operations_frozen FROM treasury_state ORDER BY id LIMIT 1`,
  );
  if (state?.operations_frozen) {
    throw new Error("UStack operations are temporarily frozen. Please try again later.");
  }
}