import assert from "node:assert/strict";
import { prisma } from "../config/db.js";
import { markOrderPaid, shipOrder } from "../services/order-service.js";

// Une commande doit être payée avant d'être expédiée, une seule fois.
async function main() {
  const suffix = Date.now().toString();
  let productId: string | undefined;

  try {
    const product = await prisma.product.create({
      data: { code: `SHIP${suffix}`, name: "TEST EXPEDITION", price: 1000, stock: 0 },
    });
    productId = product.id;
    const order = await prisma.order.create({
      data: { productId, customerFbId: `SHIP_${suffix}`, status: "CONFIRMED" },
    });

    assert.equal((await shipOrder(order.id)).success, false);
    console.log("SUCCÈS : expédition refusée avant le paiement.");

    assert.equal((await markOrderPaid(order.id)).success, true);
    assert.equal((await shipOrder(order.id)).success, true);
    assert.equal((await shipOrder(order.id)).success, false);
    console.log("SUCCÈS : commande payée puis expédiée une seule fois.");
  } finally {
    if (productId) {
      await prisma.order.deleteMany({ where: { productId } });
      await prisma.product.delete({ where: { id: productId } });
    }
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
