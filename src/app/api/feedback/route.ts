import { z } from "zod";
import { authed } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { getAccessibleDocument } from "@/lib/teams";

const Body = z.object({
  documentId: z.string().uuid(),
  rating: z.union([z.literal(1), z.literal(-1)]),
  comment: z.string().trim().max(1000).optional(),
});

export const POST = authed(async ({ req, user }) => {
  const body = Body.parse(await req.json());
  await getAccessibleDocument(user, body.documentId);
  await db.insert(schema.feedback).values({ userId: user.id, documentId: body.documentId, rating: body.rating, comment: body.comment });
  return { ok: true };
});
