import test from "node:test";
import assert from "node:assert/strict";

import { createProduct } from "../services/product-service.js";

// La validation échoue avant tout accès à la base : aucune donnée créée.
test("Une variante en double donne un message lisible", async () => {
  await assert.rejects(
    createProduct({
      code: "TESTDOUBLE",
      name: "Test",
      price: 1000,
      stock: 0,
      hasVariants: true,
      variants: [
        { size: "M", color: "NOIR", stock: 1 },
        { size: "m", color: "noir", stock: 2 },
      ],
    }),
    { message: "Deux variantes ont la même combinaison." },
  );
});
