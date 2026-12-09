export type ToolPageMeta = {
  slug: "poisson-xg" | "implied-probability" | "expected-value";
  title: string;
  h1: string;
  description: string;
  summary: string;
};

export const TOOL_PAGES: ToolPageMeta[] = [
  {
    slug: "poisson-xg",
    title: "Poisson expected goals calculator",
    h1: "Poisson expected goals calculator",
    description:
      "Enter two expected goals values to estimate 1X2 probabilities and fair decimal odds with a simple independent Poisson model. Research only.",
    summary:
      "Turn home and away expected goals into scoreline probabilities, 1X2 shares, and fair odds. Illustrative math - not BeyondxG live model output.",
  },
  {
    slug: "implied-probability",
    title: "Implied probability calculator",
    h1: "Implied probability calculator",
    description:
      "Convert decimal odds to implied probability and back. Useful for reading bookmaker prices before any fair-odds compare.",
    summary:
      "Switch between decimal odds and implied probability so you can see what a price is saying before you compare it to a model.",
  },
  {
    slug: "expected-value",
    title: "Expected value calculator",
    h1: "Expected value / model edge calculator",
    description:
      "Combine a model probability with bookmaker decimal odds to estimate informational edge. Not betting advice.",
    summary:
      "Estimate model edge as probability × odds − 1 and see fair odds beside the book price. Research framing only.",
  },
];

export function getToolBySlug(slug: string): ToolPageMeta | undefined {
  return TOOL_PAGES.find((tool) => tool.slug === slug);
}
