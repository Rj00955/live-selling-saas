import { prisma } from "../config/db.js";

const details = {
  comments: { orderBy: { createdAt: "desc" as const } },
  orders: {
    orderBy: { createdAt: "desc" as const },
    include: { product: { select: { code: true, name: true, price: true } } },
  },
};

export function findActiveLive() {
  return prisma.liveSession.findFirst({
    where: { endedAt: null },
    orderBy: { startedAt: "desc" },
  });
}

type LiveWithDetails = Awaited<ReturnType<typeof loadSessions>>[number];

function loadSessions() {
  return prisma.liveSession.findMany({
    orderBy: { startedAt: "desc" },
    take: 20,
    include: details,
  });
}

// Les commandes annulées ne comptent pas dans le montant.
function summarize(session: LiveWithDetails) {
  const kept = session.orders.filter((order) => order.status !== "CANCELLED");

  return {
    id: session.id,
    title: session.title,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    commentCount: session.comments.length,
    orderCount: kept.length,
    pendingCount: kept.filter((order) => order.status === "PENDING").length,
    total: kept.reduce((sum, order) => sum + order.quantity * order.product.price, 0),
  };
}

// Le live en cours (avec son détail) et les lives terminés.
export async function getLiveOverview() {
  const sessions = await loadSessions();
  const current = sessions.find((session) => !session.endedAt);

  return {
    active: current
      ? {
          ...summarize(current),
          comments: current.comments.slice(0, 50).map((comment) => ({
            id: comment.id,
            userName: comment.userName,
            message: comment.message,
            createdAt: comment.createdAt,
          })),
          orders: current.orders.slice(0, 50).map((order) => ({
            id: order.id,
            customerName: order.customerName,
            quantity: order.quantity,
            status: order.status,
            product: order.product,
          })),
        }
      : null,
    history: sessions.filter((session) => session.endedAt).map(summarize),
  };
}

// Un seul live ouvert à la fois : renvoie null s'il y en a déjà un.
export async function startLive(title: string) {
  if (await findActiveLive()) return null;
  return prisma.liveSession.create({ data: { title } });
}

export async function endLive(id: string) {
  const updated = await prisma.liveSession.updateMany({
    where: { id, endedAt: null },
    data: { endedAt: new Date() },
  });
  return updated.count === 1;
}
