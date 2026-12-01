import {
  isTestShipWindow,
  originalForSale,
  originalIsSold,
  type Artwork,
  type Catalog,
  type PrintOption,
} from "@/lib/artwork";
import type { CatalogImportPlan } from "@/lib/catalog-import-plan";

export function catalogWithoutHolds(catalog: Catalog): Catalog {
  return {
    featuredSlug: catalog.featuredSlug,
    artworks: catalog.artworks.map((artwork) => {
      const next: Artwork = {
        ...artwork,
        images: artwork.images.map((image) => ({ ...image })),
        prints: artwork.prints?.map((print) => ({ ...print })),
      };
      delete next.originalHold;
      return next;
    }),
  };
}

export function catalogImportReport(input: {
  host: string;
  database: string;
  plan: CatalogImportPlan;
  local: Catalog;
  remote: Catalog | null;
  catalogVersion: number | null;
  blobReady: boolean;
}): string[] {
  const local = catalogWithoutHolds(input.local);
  const lines = [
    `Destination host: ${input.host}`,
    `Destination database: ${input.database}`,
    `Current catalog version: ${input.catalogVersion === null ? "none" : String(input.catalogVersion)}`,
    input.blobReady
      ? "Production Blob credentials are present."
      : "Production Blob credentials are missing. Writing is refused until they are present.",
  ];

  if (input.plan.action === "skip") {
    lines.push(input.plan.reason);
    lines.push("Would leave the Production catalog in place.");
  } else if (input.plan.action === "insert") {
    lines.push("Would create the Production catalog from this computer.");
  } else if (input.plan.action === "replace-seed") {
    lines.push("Would replace the automatic seed catalog. Production has no admin edits.");
  } else {
    lines.push(
      `Would replace the previous Production import at catalog version ${input.catalogVersion}.`,
    );
  }

  if (input.plan.action !== "skip") {
    lines.push(...changeLines(local, input.remote));
    lines.push(...summaryLines(local));
  }

  lines.push(...shipWindowLines("This computer", local));
  if (input.remote) lines.push(...shipWindowLines("Production", input.remote));

  const held = input.local.artworks.filter((artwork) => artwork.originalHold).length;
  if (held > 0) {
    lines.push(
      held === 1
        ? "One local checkout hold was left out of the import."
        : `${held} local checkout holds were left out of the import.`,
    );
  }

  lines.push("Orders were not read or copied.");
  return lines;
}

function summaryLines(catalog: Catalog) {
  const prints = catalog.artworks.reduce((sum, artwork) => sum + (artwork.prints?.length ?? 0), 0);
  const uploads = uploadCount(catalog);
  return [
    `Artworks: ${catalog.artworks.length}. Print options: ${prints}. Featured artwork: ${catalog.featuredSlug}.`,
    ...originalLines(catalog),
    uploads === 0
      ? "Uploaded photos to copy: 0."
      : `Uploaded photos to copy: ${uploads}.`,
  ];
}

function changeLines(local: Catalog, remote: Catalog | null) {
  if (!remote) return ["The destination has no catalog yet."];

  const lines: string[] = [];
  if (local.featuredSlug !== remote.featuredSlug) {
    lines.push(`Featured artwork would change from ${remote.featuredSlug} to ${local.featuredSlug}.`);
  }

  const remoteBySlug = new Map(remote.artworks.map((artwork) => [artwork.slug, artwork]));
  const localBySlug = new Map(local.artworks.map((artwork) => [artwork.slug, artwork]));

  for (const artwork of local.artworks) {
    const current = remoteBySlug.get(artwork.slug);
    if (!current) {
      lines.push(`Would add ${artwork.title}.`);
      continue;
    }
    const notes = changeNotes(current, artwork);
    if (notes.length > 0) lines.push(`${artwork.title}: ${notes.join(", ")}.`);
  }

  for (const artwork of remote.artworks) {
    if (!localBySlug.has(artwork.slug)) lines.push(`Would remove ${artwork.title}.`);
  }

  if (lines.length === 0) lines.push("The catalog fields already match this computer.");
  return lines;
}

function changeNotes(before: Artwork, after: Artwork) {
  const notes: string[] = [];
  if (
    before.title !== after.title ||
    before.status !== after.status ||
    before.widthInches !== after.widthInches ||
    before.heightInches !== after.heightInches
  ) {
    notes.push("details");
  }
  if (before.availability.join("|") !== after.availability.join("|")) notes.push("offering");
  if ((before.estimatedPrintShipping ?? "") !== (after.estimatedPrintShipping ?? "")) {
    notes.push("ship window");
  }
  if ((before.estimatedCompletion ?? "") !== (after.estimatedCompletion ?? "")) {
    notes.push("completion");
  }
  if (
    before.originalPrice !== after.originalPrice ||
    before.originalShippingCents !== after.originalShippingCents
  ) {
    notes.push("original price or shipping");
  }
  if (printSignature(before.prints) !== printSignature(after.prints)) notes.push("prints");
  if (imageSignature(before) !== imageSignature(after)) notes.push("photos");
  return notes;
}

function originalLines(catalog: Catalog) {
  const listed = catalog.artworks.filter(
    (artwork) => originalForSale(artwork) || originalIsSold(artwork) || artwork.originalPrice,
  );
  if (listed.length === 0) return ["Original listings: 0."];

  return listed.map((artwork) => {
    if (originalIsSold(artwork) && !originalForSale(artwork)) {
      return `Original sold: ${artwork.title}.`;
    }
    const price = formatDollars(artwork.originalPrice ?? 0);
    const shipping = formatCents(artwork.originalShippingCents ?? 0);
    return `Original available: ${artwork.title}, ${price}, shipping ${shipping}.`;
  });
}

function shipWindowLines(place: string, catalog: Catalog) {
  const flagged = catalog.artworks.filter((artwork) => isTestShipWindow(artwork.estimatedPrintShipping));
  if (flagged.length === 0) return [`Test ship windows on ${place}: 0.`];
  return [
    `Replace the test ship window before publishing the listing. Found on ${place}:`,
    ...flagged.map((artwork) => `${artwork.title}: ${artwork.estimatedPrintShipping}`),
  ];
}

function uploadCount(catalog: Catalog) {
  return catalog.artworks.reduce(
    (sum, artwork) => sum + artwork.images.filter((image) => image.src.startsWith("/uploads/")).length,
    0,
  );
}

function printSignature(prints: PrintOption[] | undefined) {
  return (prints ?? [])
    .map((print) =>
      [
        print.id,
        print.type,
        print.size,
        print.price,
        print.available,
        print.shipsRolled ?? "",
        print.paper ?? "",
      ].join(":"),
    )
    .join("|");
}

function imageSignature(artwork: Artwork) {
  return artwork.images
    .map((image) => `${image.src.startsWith("/uploads/") ? "upload" : image.src}:${image.alt}`)
    .join("|");
}

function formatDollars(amount: number) {
  const [whole, fraction] = amount.toFixed(2).split(".");
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === "00" ? `$${withCommas}` : `$${withCommas}.${fraction}`;
}

function formatCents(cents: number) {
  return formatDollars(cents / 100);
}
