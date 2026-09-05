import type { ReactNode } from "react";

/**
 * Admin form-field primitives shared across CMS editors. Follow the Sure Path
 * Attorneys editorial style (subtle borders, marker-free labels, focus ring).
 */

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium uppercase tracking-[var(--tracking-overline)] text-ink-soft">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1.5 text-xs text-red-700">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${htmlFor}-hint`} className="mt-1.5 text-xs text-ink-faint">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

/** Shared input class string so every control looks consistent. */
export const inputClass = (invalid?: boolean): string => [
  "w-full rounded-[var(--radius-blob)] border bg-paper px-3.5 py-2.5 text-sm text-ink",
  "outline-none placeholder:text-ink-faint transition-colors duration-[var(--duration-fast)]",
  "focus:border-gold-500",
  invalid ? "border-red-700" : "border-line",
].filter(Boolean).join(" ");

export function TextInput({
  name,
  value,
  onChange,
  onBlur,
  placeholder,
  invalid,
  autoComplete,
  disabled,
  type,
}: {
  name: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  invalid?: boolean;
  autoComplete?: string;
  disabled?: boolean;
  type?: string;
}) {
  return (
    <input
      id={name}
      name={name}
      type={type ?? "text"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      placeholder={placeholder}
      autoComplete={autoComplete ?? "off"}
      aria-invalid={invalid}
      disabled={disabled}
      className={inputClass(invalid)}
    />
  );
}

/**
 * A "list of strings" editor for text-array fields (education, qualifications,
 * memberships, etc.). Renders one input per entry plus an add control; removal
 * is available when more than one entry exists. Values are submitted as one
 * newline-delimited hidden field.
 */
export function ReversibleList({
  name,
  values,
  onChange,
  placeholder,
  allowEmpty,
}: {
  name: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  /** When true, the list may collapse to zero entries. */
  allowEmpty?: boolean;
}) {
  const items = values.length > 0 ? values : [""];

  function setItem(index: number, value: string) {
    const next = items.slice();
    next[index] = value;
    onChange(next);
  }

  function addItem() {
    onChange([...items, ""]);
  }

  function removeItem(index: number) {
    onChange(items.filter((_, i) => i !== index));
  }

  return (
    <>
      <ul className="space-y-2">
        {items.map((value, index) => (
          <li key={index} className="flex items-start gap-2">
            <input
              id={`${name}-${index}`}
              name={name}
              value={value}
              onChange={(e) => setItem(index, e.target.value)}
              placeholder={placeholder}
              autoComplete="off"
              className={inputClass()}
            />
            {(items.length > 1 || allowEmpty) && (
              <button
                type="button"
                onClick={() => removeItem(index)}
                aria-label={`Remove entry`}
                className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-blob)] border border-line text-ink-faint transition-colors hover:border-red-700 hover:text-red-700"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={addItem}
        className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-navy-800 transition-colors hover:text-gold-600"
      >
        <span aria-hidden="true">+</span> Add
      </button>
    </>
  );
}