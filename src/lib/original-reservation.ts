import "server-only";
import { neon } from "@neondatabase/serverless";
import { AdminError } from "@/lib/admin-error";
import { originalForSale, type Artwork } from "@/lib/artwork";
import { readCatalog, storageTarget, updateCatalog } from "@/lib/catalog-store";

const CLAIM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * One row per painting. The insert is a single statement, so two checkouts
 * cannot both reserve the same original.
 */
const RESERVE = `
INSERT INTO original_reservation (artwork_slug, claim_id, reserved_at)
SELECT $1, $2, now()
FROM artwork_catalog AS catalog
WHERE catalog.id = 1
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(catalog.document->'artworks') AS art
    WHERE art->>'slug' = $1
      AND jsonb_exists(art->'availability', 'original-available')
      AND NOT jsonb_exists(art->'availability', 'original-sold')
      AND (art->>'originalPrice')::numeric > 0
      AND (art->>'originalShippingCents')::numeric >= 0
  )
ON CONFLICT (artwork_slug) DO NOTHING
RETURNING artwork_slug
`;

export async function reserveOriginals(slugs: string[], claimId: string) {
  if (slugs.length === 0) return;
  assertClaim(claimId);

  if (storageTarget().mode === "cloud") {
    const reserved: string[] = [];

    try {
      for (const slug of slugs) {
        const artwork = await reservedArtwork(slug, claimId);
        if (!artwork) throw new AdminError("That original is no longer available.");
        reserved.push(slug);
      }
    } catch (error) {
      await releaseOriginalReservation(reserved, claimId, "");
      throw error;
    }

    return;
  }

  await updateCatalog((catalog) => {
    const artworks = slugs.map((slug) => {
      const artwork = catalog.artworks.find((item) => item.slug === slug);
      if (!artwork || !originalForSale(artwork)) {
        throw new AdminError(
          artwork ? `${artwork.title} is no longer available.` : "That original is no longer available.",
        );
      }
      if (artwork.originalHold && artwork.originalHold.claimId !== claimId) {
        throw new AdminError(`${artwork.title} is already being purchased.`);
      }
      return artwork;
    });

    const at = new Date().toISOString();
    for (const artwork of artworks) {
      artwork.originalHold = { claimId, at };
    }
  });
}

export async function attachOriginalReservation(
  slugs: string[],
  claimId: string,
  sessionId: string,
) {
  if (slugs.length === 0) return;
  assertClaim(claimId);

  if (storageTarget().mode === "cloud") {
    const sql = neon(cloudUrl());
    for (const slug of slugs) {
      const rows = await sql.query(
        `UPDATE original_reservation
         SET stripe_session_id = $3
         WHERE artwork_slug = $1 AND claim_id = $2
         RETURNING artwork_slug`,
        [slug, claimId, sessionId],
      );
      if (rows.length === 0) {
        throw new AdminError("Checkout could not start. Try again.");
      }
    }
    return;
  }

  await updateCatalog((catalog) => {
    for (const slug of slugs) {
      const artwork = catalog.artworks.find((item) => item.slug === slug);
      if (!artwork?.originalHold || artwork.originalHold.claimId !== claimId) {
        throw new AdminError("Checkout could not start. Try again.");
      }
      artwork.originalHold.sessionId = sessionId;
    }
  });
}

/** Drop only the hold that belongs to this checkout. A sold original stays sold. */
export async function releaseOriginalReservation(
  slugs: string[],
  claimId: string,
  sessionId: string,
) {
  if (slugs.length === 0 || !CLAIM_ID.test(claimId)) return;

  if (storageTarget().mode === "cloud") {
    const sql = neon(cloudUrl());
    for (const slug of slugs) {
      await sql.query(
        `DELETE FROM original_reservation
         WHERE artwork_slug = $1
           AND (claim_id = $2 OR ($3 <> '' AND stripe_session_id = $3))`,
        [slug, claimId, sessionId],
      );
    }
    return;
  }

  await updateCatalog((catalog) => {
    for (const slug of slugs) {
      const artwork = catalog.artworks.find((item) => item.slug === slug);
      if (!artwork?.originalHold) continue;
      const hold = artwork.originalHold;
      if (hold.claimId === claimId || (sessionId && hold.sessionId === sessionId)) {
        delete artwork.originalHold;
      }
    }
  });
}

/**
 * Payment is final. A repeated webhook leaves an already sold original sold
 * and still clears this checkout's hold.
 */
export async function sellOriginals(slugs: string[], claimId: string, sessionId: string) {
  if (slugs.length === 0) return;

  await updateCatalog((catalog) => {
    for (const slug of slugs) {
      const artwork = catalog.artworks.find((item) => item.slug === slug);
      if (!artwork?.availability.includes("original-available")) continue;
      artwork.availability = artwork.availability.map((offering) =>
        offering === "original-available" ? "original-sold" : offering,
      );
      delete artwork.originalHold;
    }
  });

  await releaseOriginalReservation(slugs, claimId, sessionId);
}

async function reservedArtwork(slug: string, claimId: string) {
  const url = cloudUrl();
  const sql = neon(url);
  await ensureReservationTable(sql);
  const rows = await sql.query(RESERVE, [slug, claimId]);
  if (rows.length > 0) return slug;

  const catalog = await readCatalog();
  const artwork = catalog.artworks.find((item) => item.slug === slug);
  throw unavailable(artwork);
}

function unavailable(artwork: Artwork | undefined): AdminError {
  if (!artwork || !artwork.availability.includes("original-available")) {
    return new AdminError(
      artwork ? `${artwork.title} is no longer available.` : "That original is no longer available.",
    );
  }
  return new AdminError(`${artwork.title} is already being purchased.`);
}

function cloudUrl() {
  const storage = storageTarget();
  if (storage.mode !== "cloud") {
    throw new Error("Original reservations need Postgres.");
  }
  return storage.databaseUrl;
}

async function ensureReservationTable(sql: { query: (text: string) => Promise<unknown> }) {
  await sql.query(
    `CREATE TABLE IF NOT EXISTS original_reservation (
      artwork_slug text PRIMARY KEY,
      claim_id text NOT NULL,
      stripe_session_id text,
      reserved_at timestamptz NOT NULL
    )`,
  );
}

function assertClaim(claimId: string) {
  if (!CLAIM_ID.test(claimId)) throw new AdminError("Checkout could not start. Try again.");
}
