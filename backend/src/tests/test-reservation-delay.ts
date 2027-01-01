import assert from "node:assert/strict";
import { prisma } from "../config/db.js";
import {
  getReservationHours,
  setReservationHours,
} from "../services/settings-service.js";

// Vérifie que le délai choisi est bien relu, puis remet l'ancien réglage.
async function main() {
  const previous = await getReservationHours();

  try {
    await setReservationHours(36);
    assert.equal(await getReservationHours(), 36);
    console.log("SUCCÈS : le délai choisi (36 h) est enregistré.");
  } finally {
    await setReservationHours(previous);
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
