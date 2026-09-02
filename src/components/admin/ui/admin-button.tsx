import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

const base =
  "inline-flex items-center justify-center gap-2 rounded-[var(--radius-blob)] " +
  "font-medium tracking-wide transition-colors duration-[var(--duration-fast)] " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 select-none disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "bg-navy-800 text-paper hover:bg-navy-700 active:bg-navy-900",
  secondary:
    "border border-line bg-paper text-ink hover:border-navy-800 hover:text-navy-800",
  ghost: "text-ink-soft hover:bg-navy-800/5 hover:text-navy-800",
  danger: "bg-red-700 text-paper hover:bg-red-800",
};

const sizes: Record<Size, string> = {
  sm: "text-sm px-3.5 py-2",
  md: "text-[0.875rem] px-5 py-2.5",
};

type CommonProps = {
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  className?: string;
};

type AsButton = CommonProps & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };
type AsLink = CommonProps & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };
export type AdminButtonProps = AsButton | AsLink;

function classes(variant: Variant, size: Size, className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

/** Restrained control used across the admin chrome. */
export function AdminButton(props: AdminButtonProps) {
  const { children, variant = "primary", size = "md", className } = props;

  if (typeof props.href === "string") {
    const { href, ...rest } = props as AsLink;
    const internal = href.startsWith("/");
    const anchorClass = classes(variant, size, className);
    if (internal) {
      return (
        <Link href={href} className={anchorClass} {...rest}>
          {children}
        </Link>
      );
    }
    return (
      <a href={href} className={anchorClass} {...rest}>
        {children}
      </a>
    );
  }

  const { type = "button", ...rest } = props as AsButton;
  return (
    <button type={type} className={classes(variant, size, className)} {...rest}>
      {children}
    </button>
  );
}