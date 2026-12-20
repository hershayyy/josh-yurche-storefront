import Link from "next/link";
import { Suspense } from "react";
import { moveArtwork } from "@/app/admin/actions";
import { PageTitle } from "@/components/page-shell";
import { availabilitySummary, formatDimensions, isTestShipWindow, statusLabel } from "@/lib/artwork";
import { requireAdmin } from "@/lib/admin-auth";
import { readCatalog } from "@/lib/catalog-store";

type PaintingListProps = {
  searchParams: Promise<{ moved?: string; orderError?: string }>;
};

export default function AdminHomePage(props: PaintingListProps) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading paintings…</p>}>
      <PaintingList {...props} />
    </Suspense>
  );
}

async function PaintingList({ searchParams }: PaintingListProps) {
  await requireAdmin();
  const catalog = await readCatalog();
  const { moved, orderError } = await searchParams;

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <PageTitle>Paintings</PageTitle>
        <Link
          href="/admin/artwork/new"
          className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
        >
          Add artwork
        </Link>
      </div>
      {catalog.artworks.length > 1 ? (
        <p className="mt-3 text-sm text-muted">
          Choose a position and select Move to update the public gallery order.
        </p>
      ) : null}
      {orderError ? <p role="alert" className="mt-3 text-sm">{orderError}</p> : null}
      {catalog.artworks.length === 0 ? (
        <p className="mt-8 text-sm text-muted">No paintings yet.</p>
      ) : (
        <ol className="mt-8 divide-y divide-line border-y border-line">
          {catalog.artworks.map((artwork, index) => {
            const featured = artwork.slug === catalog.featuredSlug;
            const image = artwork.images[0];

            return (
              <li key={artwork.slug} id={`artwork-${artwork.slug}`} className="scroll-mt-4 py-5">
                <Link
                  href={`/admin/artwork/${artwork.slug}`}
                  className="flex min-h-11 gap-4"
                >
                  <span
                    className="relative w-20 shrink-0 overflow-hidden border border-line bg-mat"
                    style={{
                      aspectRatio: `${artwork.widthInches} / ${artwork.heightInches}`,
                    }}
                  >
                    {image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={image.src}
                        alt=""
                        className="absolute inset-0 h-full w-full object-contain"
                      />
                    ) : null}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-serif text-xl tracking-tight">
                      {artwork.title}
                    </span>
                    <span className="mt-1 block text-sm text-muted">
                      {statusLabel(artwork)} · {formatDimensions(artwork)}
                    </span>
                    <span className="mt-1 block text-sm">
                      {availabilitySummary(artwork)}
                      {featured ? " · Featured" : ""}
                    </span>
                    {isTestShipWindow(artwork.estimatedPrintShipping) ? (
                      <span className="mt-1 block text-sm">
                        Test ship window. Replace it before publishing.
                      </span>
                    ) : null}
                  </span>
                </Link>
                {catalog.artworks.length > 1 ? (
                  <form action={moveArtwork} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <input type="hidden" name="slug" value={artwork.slug} />
                    <label htmlFor={`position-${artwork.slug}`}>Gallery position</label>
                    <select
                      key={index}
                      id={`position-${artwork.slug}`}
                      name="position"
                      aria-label={`Gallery position for ${artwork.title}`}
                      defaultValue={index + 1}
                      className="min-h-11 border border-line bg-background px-3"
                    >
                      {catalog.artworks.map((item, position) => (
                        <option key={item.slug} value={position + 1}>{position + 1}</option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      aria-label={`Move ${artwork.title}`}
                      className="min-h-11 border border-foreground px-4"
                    >
                      Move
                    </button>
                    {moved === artwork.slug ? <span role="status">Gallery order saved.</span> : null}
                  </form>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
