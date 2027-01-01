import assert from "node:assert/strict";
import { prisma } from "../config/db.js";
import { createOrderFromComment } from "../services/order-service.js";
import {
  getOutOfStockPolicy,
  setOutOfStockPolicy,
} from "../services/settings-service.js";

// En mode « refus » : ni commande ni liste d'attente. Le réglage est remis ensuite.
async function main() {
  const suffix = Date.now().toString();
  const code = `REFUS${suffix}`;
  const fbUserId = `REFUS_CLIENT_${suffix}`;
  const commentId = `REFUS_COMMENT_${suffix}`;
  const previous = await getOutOfStockPolicy();
  let productId: string | undefined;

  try {
    const product = await prisma.product.create({
      data: { code, name: "TEST REFUS", price: 1000, stock: 0 },
    });
    productId = product.id;
    await setOutOfStockPolicy("REFUSE");

    const result = await createOrderFromComment({
      productCode: code,
      customerFbId: fbUserId,
      sourceCommentId: commentId,
    });

    assert.equal("refused" in result && result.refused, true);
    assert.equal(
      await prisma.waitlistEntry.count({ where: { fbCommentId: commentId } }),
      0,
    );
    assert.equal(await prisma.order.count({ where: { productId } }), 0);
    console.log("SUCCÈS : commande refusée, aucun client en liste d'attente.");
  } finally {
    await setOutOfStockPolicy(previous);
    if (productId) await prisma.product.delete({ where: { id: productId } });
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
