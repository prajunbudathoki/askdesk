import { cn } from "cn";
import Link from "next/link";
import { LogoMark } from "@/components/landing/icons";

export function Logo({
  href = "/",
  className,
  markClassName,
}: {
  href?: string;
  className?: string;
  markClassName?: string;
}) {
  return (
    <Link
      href={href}
      aria-label="Ask Desk"
      className={cn(
        "inline-flex items-center gap-2 text-[15.5px] tracking-[-0.03em] text-foreground",
        className,
      )}
    >
      <LogoMark className={cn("size-5", markClassName)} />
      <span className="font-semibold">
        Ask<span className="font-normal"> Desk</span>
      </span>
    </Link>
  );
}
