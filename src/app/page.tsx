import type { Metadata } from "next";
import { Suspense } from "react";
import { ArtworkMedia } from "@/components/artwork-media";
import { CommissionForm } from "@/components/commission-form";
import { SocialLinks } from "@/components/social-links";
import { artistBiography, artistPortrait } from "@/lib/site";
import { ArtworkCard } from "@/components/artwork-card";
import { FeaturedPainting } from "@/components/featured-painting";
import { PageShell } from "@/components/page-shell";
import { formatDimensions, statusLabel } from "@/lib/artwork";
import { getArtworks, getFeaturedArtwork } from "@/lib/catalog";

export async function generateMetadata(): Promise<Metadata> {
  const featured = await getFeaturedArtwork();

  if (!featured) {
    return { description: "Paintings by Josh Yurche." };
  }

  return {
    description: `${featured.title}, a ${formatDimensions(featured, "long")} painting by Josh Yurche. ${statusLabel(featured)}.`,
  };
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <PageShell>
          <p className="text-sm text-muted">Loading gallery…</p>
        </PageShell>
      }
    >
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  const [featured, artworks] = await Promise.all([
    getFeaturedArtwork(),
    getArtworks(),
  ]);

  return (
    <PageShell>
      {featured ? (
        <FeaturedPainting artwork={featured} />
      ) : (
        <h1 className="font-serif text-3xl tracking-tight">Josh Yurche</h1>
      )}

      <section id="gallery" tabIndex={-1} className="mt-16 scroll-mt-6 sm:mt-24" aria-labelledby="gallery-heading">
        <h2 id="gallery-heading" className="font-serif text-3xl tracking-tight sm:text-4xl">
          Gallery
        </h2>
        {artworks.length > 0 ? (
          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:gap-x-8">
            {artworks.map((artwork) => (
              <li key={artwork.slug}>
                <ArtworkCard artwork={artwork} heading="h3" compact />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-6 text-sm text-muted">No paintings listed yet.</p>
        )}
      </section>

      <section id="about" tabIndex={-1} className="mt-16 scroll-mt-6 border-t border-line pt-10 sm:mt-24" aria-labelledby="about-heading">
        <h2 id="about-heading" className="font-serif text-3xl tracking-tight sm:text-4xl">
          About
        </h2>
        <div className="mt-6 grid items-start gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-10">
          <figure className="max-w-xs">
            <div className="relative aspect-[3/4] overflow-hidden border border-line bg-mat">
              <ArtworkMedia
                src={artistPortrait.src}
                alt={artistPortrait.alt}
                placeholder="Photo of Josh"
                sizes="(max-width: 360px) calc(100vw - 40px), 320px"
              />
            </div>
          </figure>
          <div>
            <p className="max-w-prose whitespace-pre-wrap text-base leading-7">
              {artistBiography.trim()}
            </p>
            <SocialLinks />
          </div>
        </div>
      </section>

      <section id="commissions" tabIndex={-1} className="mt-16 scroll-mt-6 border-t border-line pt-10 sm:mt-24" aria-labelledby="commissions-heading">
        <h2 id="commissions-heading" className="font-serif text-3xl tracking-tight sm:text-4xl">
          Commissions
        </h2>
        <div className="max-w-xl">
          <p className="mt-4 text-base leading-7">
            Tell Josh about a project. He replies by email.
          </p>
          <CommissionForm />
        </div>
      </section>
    </PageShell>
  );
}
