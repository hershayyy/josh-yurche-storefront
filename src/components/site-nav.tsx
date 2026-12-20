import { primaryNav } from "@/lib/navigation";

export function SiteNav() {
  return (
    <nav aria-label="Primary" className="flex flex-wrap items-center gap-x-4 text-sm">
      {primaryNav.map((item) => (
        <a
          key={item.href}
          href={item.href}
          className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
        >
          {item.label}
        </a>
      ))}
    </nav>
  );
}
