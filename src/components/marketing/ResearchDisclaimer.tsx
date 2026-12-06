import { DisclaimerBanner } from "@/components/marketing/DisclaimerBanner";

/** Compact anti-tipster research framing used on guides and tools. */
export function ResearchDisclaimer({ className }: { className?: string }) {
  return (
    <DisclaimerBanner className={className}>
      Probabilities, fair odds, and calculator outputs are statistical estimates for entertainment
      and research. They are not tipster picks, not betting advice, and not a promise of profit.
      Past results are not indicative of future results. 18+.
    </DisclaimerBanner>
  );
}
