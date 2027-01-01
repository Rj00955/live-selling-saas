import assert from "node:assert/strict";
import { prisma } from "../config/db.js";
import { createOrderFromComment } from "../services/order-service.js";
import { updateProduct } from "../services/product-service.js";

// Stock 2, le client A en demande 5 (il attend), puis le client B en demande 1 :
// B ne doit pas passer devant A.
async function main() {
  const suffix = Date.now().toString();
  const productCode = `QUEUE${suffix}`;
  const fbIds = [`QUEUE_A_${suffix}`, `QUEUE_B_${suffix}`];
  const commentIds = [`QUEUE_COMMENT_A_${suffix}`, `QUEUE_COMMENT_B_${suffix}`];
  const quantities = [5, 1];

  let productId: string | undefined;

  try {
    const product = await prisma.product.create({
      data: { code: productCode, name: "TEST FILE", price: 1000, stock: 2 },
    });
    productId = product.id;

    for (let index = 0; index < 2; index++) {
      const customer = await prisma.customer.create({
        data: { fbUserId: fbIds[index], name: `Client QUEUE ${index + 1}` },
      });
      await prisma.comment.create({
        data: {
          fbCommentId: commentIds[index],
          fbUserId: fbIds[index],
          userName: `Client QUEUE ${index + 1}`,
          message: `Je prends ${productCode}`,
          customerId: customer.id,
        },
      });

      const result = await createOrderFromComment({
        productCode,
        quantity: quantities[index],
        customerFbId: fbIds[index],
        customerName: `Client QUEUE ${index + 1}`,
        sourceCommentId: commentIds[index],
      });

      assert.equal(result.success, false);
      assert.equal(result.waitlisted, true);
    }

    const before = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    assert.equal(before.stock, 2);
    assert.equal(await prisma.order.count({ where: { productId } }), 0);
    console.log("SUCCÈS : le nouveau client attend derrière le premier.");

    await updateProduct(product.id, { stock: 6 });

    assert.equal(
      await prisma.order.count({ where: { productId, status: "PENDING" } }),
      2,
    );
    const after = await prisma.product.findUniqueOrThrow({
      where: { id: product.id },
    });
    assert.equal(after.stock, 0);
    console.log("SUCCÈS : les deux clients sont servis après l'ajout de stock.");
  } finally {
    if (productId) {
      await prisma.stockMovement.deleteMany({ where: { productId } });
    }
    await prisma.waitlistEntry.deleteMany({
      where: { fbCommentId: { in: commentIds } },
    });
    if (productId) {
      await prisma.order.deleteMany({ where: { productId } });
    }
    await prisma.comment.deleteMany({
      where: { fbCommentId: { in: commentIds } },
    });
    if (productId) {
      await prisma.product.delete({ where: { id: productId } });
    }
    await prisma.customer.deleteMany({ where: { fbUserId: { in: fbIds } } });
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
