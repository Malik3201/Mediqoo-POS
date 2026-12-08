import Link from "next/link";

interface BrandLogoProps {
  href?: string;
  variant?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function BrandLogo({
  href = "/",
  variant = "light",
  size = "md",
  className = "",
}: BrandLogoProps) {
  const heightClass =
    size === "sm" ? "h-5" : size === "lg" ? "h-8" : "h-6 sm:h-7";
  const badgeTextClass =
    size === "sm"
      ? "text-[11px] px-1.5 py-0.5"
      : size === "lg"
        ? "text-sm px-2.5 py-0.5"
        : "text-xs px-2 py-0.5";

  const content = (
    <span className={`inline-flex items-center gap-2 select-none group ${className}`}>
      {variant === "dark" ? (
        <span className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 shadow-sm ring-1 ring-white/15 transition-transform duration-200 group-hover:scale-[1.02]">
          <img
            src="/aivrasol-wordmark-orange.png"
            alt="AivraSol"
            className={`${heightClass} w-auto object-contain`}
          />
          <span
            className={`inline-flex items-center rounded-md bg-[#EA580C] font-display font-extrabold tracking-wider text-white ${badgeTextClass}`}
          >
            POS
          </span>
        </span>
      ) : (
        <span className="inline-flex items-center gap-2">
          <img
            src="/aivrasol-wordmark-orange.png"
            alt="AivraSol"
            className={`${heightClass} w-auto object-contain transition-opacity duration-200 group-hover:opacity-90`}
          />
          <span
            className={`inline-flex items-center rounded-md bg-[#EA580C] font-display font-extrabold tracking-wider text-white shadow-[0_1px_2px_rgba(234,88,12,0.28)] transition-transform duration-200 group-hover:-translate-y-0.5 ${badgeTextClass}`}
          >
            POS
          </span>
        </span>
      )}
    </span>
  );

  if (!href) return content;
  return (
    <Link href={href} aria-label="AivraSolPOS Home" className="focus:outline-none">
      {content}
    </Link>
  );
}
