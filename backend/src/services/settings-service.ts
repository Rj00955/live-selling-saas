import type { Prisma } from "@prisma/client";
import { prisma } from "../config/db.js";

export const MIN_RESERVATION_HOURS = 24;
export const MAX_RESERVATION_HOURS = 48;
const RESERVATION_HOURS_KEY = "reservationHours";

// Délai de réservation choisi par le vendeur (24 h par défaut).
// Il s'applique aux nouvelles réservations uniquement.
export async function getReservationHours(
  db: Prisma.TransactionClient = prisma,
): Promise<number> {
  const setting = await db.shopSetting.findUnique({
    where: { key: RESERVATION_HOURS_KEY },
  });
  const hours = Number(setting?.value);

  return Number.isInteger(hours) &&
    hours >= MIN_RESERVATION_HOURS &&
    hours <= MAX_RESERVATION_HOURS
    ? hours
    : MIN_RESERVATION_HOURS;
}

export async function setReservationHours(hours: number): Promise<void> {
  await prisma.shopSetting.upsert({
    where: { key: RESERVATION_HOURS_KEY },
    update: { value: String(hours) },
    create: { key: RESERVATION_HOURS_KEY, value: String(hours) },
  });
}

export const OUT_OF_STOCK_POLICIES = ["WAITLIST", "REFUSE"] as const;
export type OutOfStockPolicy = (typeof OUT_OF_STOCK_POLICIES)[number];
const OUT_OF_STOCK_KEY = "outOfStockPolicy";

// Que faire quand le stock manque : liste d'attente (défaut) ou refus.
export async function getOutOfStockPolicy(): Promise<OutOfStockPolicy> {
  const setting = await prisma.shopSetting.findUnique({
    where: { key: OUT_OF_STOCK_KEY },
  });

  return setting?.value === "REFUSE" ? "REFUSE" : "WAITLIST";
}

export async function setOutOfStockPolicy(policy: OutOfStockPolicy): Promise<void> {
  await prisma.shopSetting.upsert({
    where: { key: OUT_OF_STOCK_KEY },
    update: { value: policy },
    create: { key: OUT_OF_STOCK_KEY, value: policy },
  });
}

const PURCHASE_KEYWORDS_KEY = "purchaseKeywords";

// Mots d'achat ajoutés par le vendeur, en plus des mots intégrés.
export async function getPurchaseKeywords(): Promise<string[]> {
  const setting = await prisma.shopSetting.findUnique({
    where: { key: PURCHASE_KEYWORDS_KEY },
  });

  return setting?.value ? setting.value.split(",") : [];
}

export async function setPurchaseKeywords(keywords: string[]): Promise<void> {
  const value = [...new Set(keywords)].join(",");

  await prisma.shopSetting.upsert({
    where: { key: PURCHASE_KEYWORDS_KEY },
    update: { value },
    create: { key: PURCHASE_KEYWORDS_KEY, value },
  });
}
