/**
 * Campaign dispatch constants (Phase 23).
 *
 * Kept free of any server/runtime import (`db`, `next`, email internals) so
 * client components (e.g. the admin send panel) can read the send ceiling
 * without ever pulling Prisma/`pg` into the browser bundle. The engine imports
 * the same constants and uses them as the source of truth.
 */

/** Hard, server-enforced ceiling on recipients per synchronous send. */
export const CAMPAIGN_RECIPIENT_CEILING = 1000;

/** Recipients processed per dispatch chunk (bounded memory/throughput). */
export const CAMPAIGN_CHUNK_SIZE = 100;