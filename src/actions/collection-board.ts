"use server";

import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { currentCustomer } from "@/lib/customer-auth";

/** The board as saved: Excalidraw elements plus the few user-uploaded images that cannot be re-fetched. */
export type BoardData = { elements: unknown[]; files?: Record<string, { mimeType: string; dataURL: string; created: number }>; background?: string };

const MAX_BYTES = 4_000_000;

export async function loadBoard(collectionId: string): Promise<BoardData | null> {
  const customer = await currentCustomer();
  if (!customer) return null;
  const row = await db.collection.findFirst({ where: { id: collectionId, customerId: customer.id }, select: { board: true } });
  const b = row?.board as BoardData | null | undefined;
  return b && Array.isArray(b.elements) ? b : null;
}

export async function saveBoard(collectionId: string, data: BoardData): Promise<{ ok: boolean }> {
  const customer = await currentCustomer();
  if (!customer) return { ok: false };
  if (!data || !Array.isArray(data.elements) || data.elements.length > 3000) return { ok: false };
  const json = JSON.stringify(data);
  if (json.length > MAX_BYTES) return { ok: false };
  const res = await db.collection.updateMany({
    where: { id: collectionId, customerId: customer.id },
    data: { board: JSON.parse(json) as Prisma.InputJsonValue },
  });
  return { ok: res.count > 0 };
}
