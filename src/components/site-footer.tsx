import { SocialLinks } from "@/components/social-links";
import { primaryNav } from "@/lib/navigation";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto w-full max-w-5xl px-5 py-8 text-sm text-muted sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p>Josh Yurche</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-2">
            {primaryNav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="underline-offset-4 hover:underline"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
        <SocialLinks />
      </div>
    </footer>
  );
}
