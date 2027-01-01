import assert from "node:assert/strict";
import { prisma } from "../config/db.js";
import { endLive, findActiveLive, startLive } from "../services/live-service.js";
import { createOrderFromComment } from "../services/order-service.js";

// Une commande passée pendant un live lui est rattachée.
async function main() {
  if (await findActiveLive()) {
    throw new Error("Un live est en cours : terminez-le avant de lancer ce test.");
  }

  const suffix = Date.now().toString();
  const fbUserId = `LIVE_CLIENT_${suffix}`;
  const commentId = `LIVE_COMMENT_${suffix}`;
  let productId: string | undefined;
  let liveId: string | undefined;

  try {
    const live = await startLive("TEST LIVE");
    assert.ok(live);
    liveId = live.id;
    assert.equal(await startLive("DEUXIEME"), null);

    const product = await prisma.product.create({
      data: { code: `LIVE${suffix}`, name: "TEST LIVE", price: 1000, stock: 1 },
    });
    productId = product.id;
    await prisma.comment.create({
      data: { fbCommentId: commentId, fbUserId, message: "test", liveSessionId: live.id },
    });

    const result = await createOrderFromComment({
      productCode: product.code,
      customerFbId: fbUserId,
      sourceCommentId: commentId,
    });
    assert.equal(result.order?.liveSessionId, live.id);
    assert.equal(await endLive(live.id), true);
    console.log("SUCCÈS : la commande est rattachée au live, puis le live est terminé.");
  } finally {
    if (productId) {
      await prisma.stockMovement.deleteMany({ where: { productId } });
      await prisma.order.deleteMany({ where: { productId } });
      await prisma.product.delete({ where: { id: productId } });
    }
    await prisma.comment.deleteMany({ where: { fbCommentId: commentId } });
    if (liveId) await prisma.liveSession.delete({ where: { id: liveId } });
    await prisma.customer.deleteMany({ where: { fbUserId } });
  }
}

main()
  .catch((error) => {
    console.error("ÉCHEC DU TEST :", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
