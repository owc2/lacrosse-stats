import { z } from "zod";
import { playerPositions } from "./model";
export const rosterPreviewSchema = z.object({
  name: z.string().trim().min(1).max(120),
  players: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        number: z.string().regex(/^\d{1,3}$/),
        position: z.enum(playerPositions),
      }),
    )
    .min(1)
    .max(150),
});
