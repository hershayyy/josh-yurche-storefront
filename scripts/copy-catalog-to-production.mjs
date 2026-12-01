import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { put } from "@vercel/blob";
import { seedCatalog } from "../src/lib/artwork.ts";
import { hasBlobCredentials } from "../src/lib/blob-auth.ts";
import { catalogImportReport, catalogWithoutHolds } from "../src/lib/catalog-import-report.ts";
import { parseCatalog, sameCatalog } from "../src/lib/catalog-document.ts";
import { planCatalogImport } from "../src/lib/catalog-import-plan.ts";

// Catalog and uploaded photos only. This script does not read or write orders.
const root = process.cwd();
const catalogPath = path.join(root, ".data", "catalog.json");

if (process.env.COPY_TARGET !== "production") {
  fail("Set COPY_TARGET=production. This import does not read or write orders.");
}

if (process.env.VERCEL_ENV !== "production" || process.env.STORE_SCOPE !== "production") {
  fail(
    "Run this with the Production environment. STORE_SCOPE must be production, and the destination must be the Production database and Blob store.",
  );
}

const stripeKey = process.env.STRIPE_SECRET_KEY ?? "";
if (stripeKey.startsWith("sk_test_") || stripeKey.startsWith("rk_test_")) {
  fail("Refusing to import while STRIPE_SECRET_KEY is a test key.");
}

const databaseUrl = firstConfigured(
  process.env.COPY_DATABASE_URL,
  process.env.POSTGRES_URL,
  process.env.DATABASE_URL,
);

if (!databaseUrl) {
  fail(
    "The CLI withholds the sensitive Neon URL. Pass the Production URL as COPY_DATABASE_URL for this command only.",
  );
}

const destination = describeDatabase(databaseUrl);
const blobReady = hasBlobCredentials(process.env, false);

if (!existsSync(catalogPath)) {
  fail("Local catalog .data/catalog.json was not found.");
}

const local = parseCatalog(JSON.parse(readFileSync(catalogPath, "utf8")));
const current = await readDestination(databaseUrl);
const plan = planCatalogImport({
  hasCatalog: current.hasCatalog,
  catalogVersion: current.catalogVersion,
  matchesSeed: current.matchesSeed,
  importVersion: current.importVersion,
  store: "Production",
});

const report = catalogImportReport({
  host: destination.host,
  database: destination.database,
  plan,
  local,
  remote: current.catalog,
  catalogVersion: current.catalogVersion,
  blobReady,
});

for (const line of report) console.log(line);

if (plan.action === "skip") {
  console.log("No catalog was written.");
  process.exit(0);
}

if (process.env.COPY_CONFIRM !== "production") {
  console.log("Destination checked. No catalog was written. Add COPY_CONFIRM=production to write.");
  process.exit(0);
}

if (!blobReady) {
  fail("Production Blob credentials are missing. No catalog was written.");
}

const prepared = await withBlobPhotos(catalogWithoutHolds(local));
parseCatalog(prepared);
const document = JSON.stringify(prepared);
const sql = neon(databaseUrl);

await sql.query(
  `CREATE TABLE IF NOT EXISTS artwork_catalog (
    id integer PRIMARY KEY,
    version integer NOT NULL,
    document jsonb NOT NULL
  )`,
);
await sql.query(
  `CREATE TABLE IF NOT EXISTS catalog_import (
    id integer PRIMARY KEY,
    catalog_version integer NOT NULL
  )`,
);

let savedVersion;

if (plan.action === "insert") {
  await sql.query(
    "INSERT INTO artwork_catalog (id, version, document) VALUES (1, 1, $1::jsonb)",
    [document],
  );
  savedVersion = 1;
} else {
  const updated = await sql.query(
    `UPDATE artwork_catalog
     SET document = $1::jsonb, version = version + 1
     WHERE id = 1 AND version = $2
     RETURNING version`,
    [document, current.catalogVersion],
  );
  savedVersion = updated[0]?.version;
  if (typeof savedVersion !== "number") {
    fail("Production catalog changed while importing. Leaving it in place.");
  }
}

await sql.query(
  `INSERT INTO catalog_import (id, catalog_version)
   VALUES (1, $1)
   ON CONFLICT (id) DO UPDATE SET catalog_version = EXCLUDED.catalog_version`,
  [savedVersion],
);

const prints = prepared.artworks.reduce((sum, artwork) => sum + (artwork.prints?.length ?? 0), 0);
console.log(
  `Imported ${prepared.artworks.length} artworks and ${prints} print options. Featured artwork: ${prepared.featuredSlug}.`,
);
console.log("Orders were not read or copied.");

async function withBlobPhotos(catalog) {
  const artworks = [];

  for (const artwork of catalog.artworks) {
    const images = [];

    for (const image of artwork.images) {
      if (!image.src.startsWith("/uploads/")) {
        images.push(image);
        continue;
      }

      const relative = image.src.slice("/uploads/".length);
      if (relative.includes("..") || path.isAbsolute(relative)) {
        fail("A local upload path is not safe to copy.");
      }

      const file = path.join(root, "public", "uploads", relative);
      if (!existsSync(file)) fail("A local upload is missing from public/uploads.");

      const pathname = `artwork/imported/${relative.replaceAll("\\", "/")}`;
      const blob = await put(pathname, readFileSync(file), {
        access: "public",
        contentType: contentType(file),
        addRandomSuffix: false,
        allowOverwrite: true,
      });

      images.push({
        ...image,
        src: blob.url,
        source: "blob",
        key: blob.pathname,
      });
    }

    artworks.push({ ...artwork, images });
  }

  return { ...catalog, artworks };
}

async function readDestination(url) {
  const sql = neon(url);
  let catalogRows;

  try {
    catalogRows = await sql.query("SELECT version, document FROM artwork_catalog WHERE id = 1");
  } catch (error) {
    if (error && error.code === "42P01") {
      return { hasCatalog: false, catalogVersion: null, importVersion: null, matchesSeed: false, catalog: null };
    }
    fail("Could not read the destination database. Check the Production Neon URL.");
  }

  let importRows = [];
  try {
    importRows = await sql.query("SELECT catalog_version FROM catalog_import WHERE id = 1");
  } catch (error) {
    if (!error || error.code !== "42P01") {
      fail("Could not read the destination database. Check the Production Neon URL.");
    }
  }

  const row = catalogRows[0];
  if (!row) {
    return { hasCatalog: false, catalogVersion: null, importVersion: null, matchesSeed: false, catalog: null };
  }

  const catalogVersion = typeof row.version === "number" ? row.version : null;
  let document = row.document;
  if (typeof document === "string") {
    try {
      document = JSON.parse(document);
    } catch {
      fail("The Production catalog could not be read. Leaving it in place.");
    }
  }

  let catalog;
  try {
    catalog = parseCatalog(document);
  } catch {
    fail("The Production catalog could not be read. Leaving it in place.");
  }

  return {
    hasCatalog: true,
    catalogVersion,
    importVersion: typeof importRows[0]?.catalog_version === "number" ? importRows[0].catalog_version : null,
    matchesSeed: sameCatalog(catalog, seedCatalog()),
    catalog,
  };
}

function contentType(file) {
  const extension = path.extname(file).toLowerCase();
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".png") return "image/png";
  if (extension === ".webp") return "image/webp";
  fail("A local upload must be a JPEG, PNG, or WebP photo.");
}

function firstConfigured(...values) {
  return values.find((value) => value && value !== "[SENSITIVE]") || "";
}

function describeDatabase(url) {
  let parsed;

  try {
    parsed = new URL(url.replace(/^postgres(?:ql)?:/i, "https:"));
  } catch {
    fail("COPY_DATABASE_URL could not be read. Paste the Production Neon URL for this command only.");
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));

  if (!parsed.hostname || !database) {
    fail("COPY_DATABASE_URL is missing a host or database name.");
  }

  return { host: parsed.hostname, database };
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
