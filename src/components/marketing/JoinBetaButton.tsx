import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BETA_PATH } from "@/lib/marketing/beta";

type JoinBetaButtonProps = {
  href?: string;
  className?: string;
};

export function JoinBetaButton({ href = BETA_PATH, className = "" }: JoinBetaButtonProps) {
  return (
    <Link href={href} className={`join-beta-cta ${className}`.trim()}>
      <span>Join Beta</span>
      <ArrowRight className="join-beta-arrow h-4 w-4" aria-hidden />
    </Link>
  );
}
