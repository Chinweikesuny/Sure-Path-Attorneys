"use client";

import { useRef } from "react";
import { usePathname } from "next/navigation";

export type FilterOption = { value: string; label: string };

export type FilterSelect = {
  name: string;
  label: string;
  defaultValue: string;
  options: FilterOption[];
};

/** Date (YYYY-MM-DD) filter input, rendered next to the selects. */
export type FilterDateInput = {
  name: string;
  label: string;
  defaultValue: string;
};

export type AdminFilterBarProps = {
  searchName?: string;
  searchPlaceholder?: string;
  searchDefaultValue?: string;
  selects?: FilterSelect[];
  /** Optional date inputs (e.g. from/to ranges). Auto-submits on change. */
  dateInputs?: FilterDateInput[];
};

export function AdminFilterBar({
  searchName = "q",
  searchPlaceholder,
  searchDefaultValue = "",
  selects = [],
  dateInputs = [],
}: AdminFilterBarProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const pathname = usePathname();
  const showSearch = searchPlaceholder !== undefined && searchPlaceholder !== "";

  function autoSubmit() {
    formRef.current?.requestSubmit();
  }

  const showClear =
    searchDefaultValue ||
    selects.some((s) => s.defaultValue) ||
    dateInputs.some((d) => d.defaultValue);

  return (
    <form
      ref={formRef}
      method="get"
      className="flex flex-col gap-3 sm:flex-row sm:items-center"
    >
      {showSearch && (
        <>
          <label className="sr-only" htmlFor={searchName}>
            {searchPlaceholder}
          </label>
          <div className="relative flex-1">
            <input
              id={searchName}
              name={searchName}
              type="search"
              defaultValue={searchDefaultValue}
              placeholder={searchPlaceholder}
              className="w-full rounded-[var(--radius-blob)] border border-line bg-paper px-3.5 py-2.5 pr-10 text-sm text-ink outline-none placeholder:text-ink-faint focus:border-gold-500"
            />
            <button
              type="submit"
              aria-label="Search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-ink-faint transition-colors hover:text-navy-800"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </>
      )}
      {selects.map((sel) => (
        <select
          key={sel.name}
          name={sel.name}
          defaultValue={sel.defaultValue}
          onChange={autoSubmit}
          className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-2.5 text-sm text-ink outline-none focus:border-gold-500"
        >
          {sel.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ))}
      {dateInputs.map((date) => (
        <div
          key={date.name}
          className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2"
        >
          <label htmlFor={date.name} className="text-xs text-ink-faint">
            {date.label}
          </label>
          <input
            id={date.name}
            name={date.name}
            type="date"
            defaultValue={date.defaultValue}
            onChange={autoSubmit}
            className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-2.5 text-sm text-ink outline-none focus:border-gold-500"
          />
        </div>
      ))}
      {showClear && (
        <a
          href={pathname}
          className="text-sm text-ink-soft underline underline-offset-2 hover:text-navy-800"
        >
          Clear
        </a>
      )}
    </form>
  );
}
