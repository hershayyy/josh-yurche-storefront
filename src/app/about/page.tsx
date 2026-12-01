import type { Metadata } from "next";
import { ArtworkMedia } from "@/components/artwork-media";
import { PageShell, PageTitle } from "@/components/page-shell";
import { SocialLinks } from "@/components/social-links";
import { artistBiography, artistPortrait } from "@/lib/site";

export const metadata: Metadata = {
  title: "About",
  description: artistBiography,
};

export default function AboutPage() {
  const biography = artistBiography.trim();

  return (
    <PageShell narrow>
      <PageTitle>About</PageTitle>
      <figure className="mt-8 max-w-sm">
        <div className="relative aspect-[3/4] overflow-hidden border border-line bg-mat">
          <ArtworkMedia
            src={artistPortrait.src}
            alt={artistPortrait.alt}
            placeholder="Photo of Josh"
            sizes="(max-width: 768px) 80vw, 384px"
            loading="eager"
          />
        </div>
      </figure>
      {biography ? (
        <div className="mt-8 whitespace-pre-wrap text-base leading-7">
          {biography}
        </div>
      ) : null}
      <SocialLinks />
    </PageShell>
  );
}
