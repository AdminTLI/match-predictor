import Image from "next/image";
import Link from "next/link";
import { LEAGUE_PAGES } from "@/lib/marketing/leagues";

const LEAGUE_LOGOS = LEAGUE_PAGES.map((league) => ({
  slug: league.slug,
  name: league.name,
  src: `/league-logos/${league.slug}.png`,
}));

export function LeagueLogoCarousel() {
  const loop = [...LEAGUE_LOGOS, ...LEAGUE_LOGOS];

  return (
    <div
      className="league-logo-carousel relative mx-auto w-full max-w-3xl overflow-hidden"
      aria-label="Covered leagues"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[var(--background)] to-transparent sm:w-12" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[var(--background)] to-transparent sm:w-12" />
      <ul className="league-logo-carousel-track flex w-max items-center gap-5 py-2 sm:gap-6">
        {loop.map((league, index) => (
          <li
            key={`${league.slug}-${index}`}
            className="flex h-[3.75rem] w-[7.5rem] shrink-0 items-center justify-center sm:h-[4.5rem] sm:w-36"
          >
            <Link
              href={`/leagues/${league.slug}`}
              className="flex h-full w-full items-center justify-center transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              title={league.name}
              aria-label={`${league.name} league page`}
            >
              <Image
                src={league.src}
                alt={league.name}
                width={144}
                height={72}
                className="league-logo-img max-h-[3.75rem] w-auto max-w-full object-contain sm:max-h-[4.5rem]"
                unoptimized
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
