// Texte du message envoyé au client après la création d'une commande.
// Fichier volontairement sans dépendance (ni base de données, ni réseau) :
// il se teste seul.

export type OrderMessageData = {
  customerName: string | null;
  quantity: number;
  productName: string;
  size: string | null;
  color: string | null;
  unitPrice: number;
  reservationHours: number;
};

function formatAmount(amount: number): string {
  // Espaces ordinaires : certains clients Messenger affichent mal les espaces insécables.
  return new Intl.NumberFormat("fr-FR")
    .format(amount)
    .replace(/[\u202f\u00a0]/g, " ");
}

function formatVariant(size: string | null, color: string | null): string {
  const parts = [size, color].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? ` (${parts.join(", ")})` : "";
}

export function buildOrderConfirmationText(data: OrderMessageData): string {
  const name = data.customerName?.trim();
  const item = `${data.quantity} x ${data.productName}${formatVariant(
    data.size,
    data.color,
  )}`;
  const total = `${formatAmount(data.quantity * data.unitPrice)} Ar`;

  // Meta n'autorise qu'un seul message par commentaire : la conversation ne
  // continue que si le client répond. Le message l'invite donc à répondre.
  const malagasy = [
    name ? `Salama ${name}!` : "Salama!",
    `Voaray ny commande-nao: ${item}.`,
    `Vola: ${total}.`,
    `Voatokana ho anao mandritra ny ${data.reservationHours} ora ny entana.`,
    "Valio ity hafatra ity mba hanohizana ny fandoavana sy ny fanaterana.",
  ].join(" ");

  const french = [
    name ? `Bonjour ${name} !` : "Bonjour !",
    `Votre commande est bien reçue : ${item}.`,
    `Montant : ${total}.`,
    `Le produit est réservé pour vous pendant ${data.reservationHours} h.`,
    "Répondez à ce message pour continuer (paiement et livraison).",
  ].join(" ");

  return `${malagasy}\n\n${french}`;
}

export type ReplyAcknowledgementData = {
  customerName: string | null;
};

// Message envoyé quand le client répond à la confirmation de commande.
// Il ne contient aucune information de paiement : elle sera ajoutée plus tard.
export function buildReplyAcknowledgementText(
  data: ReplyAcknowledgementData,
): string {
  const name = data.customerName?.trim();

  const malagasy = [
    name ? `Misaotra ${name}!` : "Misaotra!",
    "Voaray ny hafatrao.",
    "Hifandray aminao tsy ho ela ny mpivarotra mba hamarana ny fandoavana sy ny fanaterana.",
  ].join(" ");

  const french = [
    name ? `Merci ${name} !` : "Merci !",
    "Nous avons bien reçu votre message.",
    "Le vendeur vous contacte très bientôt pour finaliser le paiement et la livraison.",
  ].join(" ");

  return `${malagasy}\n\n${french}`;
}

// Réponse publique sous le commentaire d'un client mis en liste d'attente.
// Visible par tous : ni nom, ni montant.
export const WAITLIST_PUBLIC_REPLY =
  "Lany aloha ny entana: ao anaty lisitra fiandrasana ianao. Handefasana hafatra ianao rehefa misy indray.\n" +
  "Rupture de stock : vous êtes sur la liste d'attente. Vous recevrez un message dès que l'article sera disponible.";

// Réponse publique quand un commentaire demande plusieurs produits.
export const MULTIPLE_PRODUCTS_PUBLIC_REPLY =
  "Produit iray isaky ny commentaire azafady. Soraty misaraka ny produit tsirairay.\n" +
  "Un seul produit par commentaire, s'il vous plaît. Aucune commande n'a été créée : merci d'écrire un commentaire pour chaque produit.";

// Réponse publique quand le stock manque et que la liste d'attente est désactivée.
export const OUT_OF_STOCK_PUBLIC_REPLY =
  "Lany ny entana: tsy voaray ny commande-nao.\n" +
  "Rupture de stock : votre commande n'a pas été enregistrée.";

// Message envoyé quand le vendeur valide l'expédition.
export function buildShipmentText(
  customerName: string | null,
  quantity: number,
  productName: string,
): string {
  const name = customerName?.trim();
  const item = `${quantity} x ${productName}`;

  return (
    `${name ? `Salama ${name}!` : "Salama!"} Efa nalefa ny entanao: ${item}.\n\n` +
    `${name ? `Bonjour ${name} !` : "Bonjour !"} Votre colis est expédié : ${item}.`
  );
}

// Message envoyé quand un client de la liste d'attente obtient sa réservation.
export function buildWaitlistReservationText(data: OrderMessageData): string {
  const [malagasy, french] = buildOrderConfirmationText(data).split("\n\n");

  return `Vaovao tsara: misy indray ny entana nandrasanao! ${malagasy}\n\nBonne nouvelle : l'article que vous attendiez est disponible ! ${french}`;
}
