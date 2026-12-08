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
    size === "sm" ? "h-5" : size === "lg" ? "h-8" : "h-[26px] sm:h-7";
  const posTextClass =
    size === "sm"
      ? "text-[18px] leading-none"
      : size === "lg"
        ? "text-[30px] leading-none"
        : "text-[23px] sm:text-[26px] leading-none";
  const dividerClass =
    size === "sm" ? "h-4" : size === "lg" ? "h-7" : "h-5 sm:h-6";

  const lockup = (
    <span className="inline-flex items-center gap-2.5">
      <img
        src="/aivrasol-wordmark-orange.png"
        alt="AivraSol"
        className={`${heightClass} w-auto object-contain transition-opacity duration-200 group-hover:opacity-90`}
      />
      <span
        aria-hidden="true"
        className={`${dividerClass} w-[1.5px] rounded-full bg-stone-300/90`}
      />
      <span
        className={`font-display font-extrabold tracking-[-0.03em] text-[#EA580C] transition-colors duration-200 group-hover:text-[#C2410C] ${posTextClass}`}
      >
        POS
      </span>
    </span>
  );

  const content = (
    <span className={`inline-flex items-center select-none group ${className}`}>
      {variant === "dark" ? (
        <span className="inline-flex items-center rounded-2xl bg-white px-4 py-2 shadow-sm ring-1 ring-white/15 transition-transform duration-200 group-hover:scale-[1.015]">
          {lockup}
        </span>
      ) : (
        lockup
      )}
    </span>
  );

  if (!href) return content;
  return (
    <Link href={href} aria-label="AivraSol POS Home" className="focus:outline-none">
      {content}
    </Link>
  );
}
