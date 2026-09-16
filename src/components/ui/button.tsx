import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Link } from "@/i18n/navigation";

type Variant = "solid" | "outline" | "ghost" | "gold" | "on-dark" | "outline-dark";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-[var(--radius-blob)] " +
  "font-medium tracking-wide transition-colors duration-[var(--duration-fast)] " +
  "focus-visible:outline-2 focus-visible:outline-offset-3 select-none";

const variants: Record<Variant, string> = {
  solid:
    "bg-navy-800 text-paper hover:bg-navy-700 active:bg-navy-900",
  gold:
    "bg-gold-500 text-paper hover:bg-gold-600 active:bg-gold-700",
  outline:
    "border border-navy-800 text-navy-800 hover:bg-navy-800 hover:text-paper",
  ghost:
    "text-navy-800 hover:bg-navy-800/5",
  "on-dark":
    "bg-paper text-navy-800 hover:bg-gold-300 hover:text-navy-900",
  "outline-dark":
    "border border-line-on-dark text-paper hover:border-paper/70 hover:bg-paper/10",
};

const sizes: Record<Size, string> = {
  sm: "text-sm px-4 py-2",
  md: "text-[0.9375rem] px-6 py-3",
  lg: "text-base px-7 py-3.5",
};

function buttonClasses(variant: Variant, size: Size, className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

type CommonProps = {
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  className?: string;
};

type ButtonAsButton = CommonProps &
  ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };

type ButtonAsLink = CommonProps &
  AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export type ButtonProps = ButtonAsButton | ButtonAsLink;

/**
 * Button system. Accepts either an `href` (renders an anchor, external links
 * open in a new tab) or button semantics. Colour-coded variants are kept
 * restrained; gold is reserved for select primary actions.
 */
export function Button(props: ButtonProps) {
  const { children, variant = "solid", size = "md", className, ...rest } = props;

  if (typeof props.href === "string") {
    const { href, target, rel, ...anchorAttrs } = rest as ButtonAsLink;
    const external =
      target === "_blank" || /^https?:\/\//.test(href) || href.startsWith("//");
    if (external) {
      return (
        <a
          href={href}
          target={target}
          rel={external ? "noopener noreferrer" : rel}
          className={buttonClasses(variant, size, className)}
          {...anchorAttrs}
        >
          {children}
        </a>
      );
    }
    // Internal links go through next-intl so the active locale is prefixed.
    return (
      <Link href={href} className={buttonClasses(variant, size, className)} {...anchorAttrs}>
        {children}
      </Link>
    );
  }

  const { type = "button", ...buttonAttrs } = rest as ButtonAsButton;
  return (
    <button type={type} className={buttonClasses(variant, size, className)} {...buttonAttrs}>
      {children}
    </button>
  );
}
