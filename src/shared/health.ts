import { z } from "zod";

/** What the server says about itself. Holds no private details, because anyone can ask. */
export const healthSchema = z.object({ database: z.enum(["connected", "unreachable"]) });

export type Health = z.infer<typeof healthSchema>;
