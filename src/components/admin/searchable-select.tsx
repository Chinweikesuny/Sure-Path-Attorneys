"use client";

import { useEffect, useId, useRef, useState } from "react";

export type SearchableSelectOption = {
  value: string;
  label: string;
};

type AddNewOption = {
  fieldName: string;
  entityName: string;
  label: string;
  placeholder: string;
  helperText: string;
};

type SearchableSelectProps = {
  name: string;
  label: string;
  options: SearchableSelectOption[];
  defaultValue?: string;
  emptyOptionLabel: string;
  addNewOption?: AddNewOption;
  className?: string;
  compact?: boolean;
};

export function SearchableSelect({
  name,
  label,
  options,
  defaultValue = "",
  emptyOptionLabel,
  addNewOption,
  className,
  compact = false,
}: SearchableSelectProps) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const newOptionRef = useRef<HTMLInputElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  const [selectedValue, setSelectedValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [addingNewOption, setAddingNewOption] = useState(false);
  const [newOptionDraft, setNewOptionDraft] = useState("");
  const [newOptionName, setNewOptionName] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredOptions = options.filter(
    (option) => option.label.toLocaleLowerCase().includes(normalizedQuery),
  );
  const selectedLabel = newOptionName
    ? `New ${addNewOption?.entityName ?? label.toLocaleLowerCase()}: ${newOptionName}`
    : options.find((option) => option.value === selectedValue)?.label ?? emptyOptionLabel;

  useEffect(() => {
    if (!open) return;
    if (addingNewOption) newOptionRef.current?.focus();
    else searchRef.current?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [addingNewOption, open]);

  function openMenu() {
    setQuery("");
    setOpen(true);
  }

  function selectOption(value: string) {
    setSelectedValue(value);
    setNewOptionName("");
    setNewOptionDraft("");
    setAddingNewOption(false);
    setQuery("");
    setOpen(false);
    triggerRef.current?.focus();
  }

  function commitNewOption() {
    const name = newOptionDraft.trim();
    if (!name) return;
    setSelectedValue("");
    setNewOptionName(name);
    setNewOptionDraft("");
    setAddingNewOption(false);
    setQuery("");
    setOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div ref={rootRef} className={`relative ${className ?? ""}`}>
      <label
        htmlFor={`${id}-trigger`}
        className={compact ? "block text-xs text-ink-soft" : "block text-sm text-ink-soft"}
      >
        {label}
      </label>
      <input type="hidden" name={name} value={selectedValue} />
      {addNewOption && (
        <input type="hidden" name={addNewOption.fieldName} value={newOptionName} />
      )}
      <button
        ref={triggerRef}
        id={`${id}-trigger`}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        onClick={open ? () => setOpen(false) : openMenu}
        className={`mt-1 flex w-full items-center justify-between gap-2 rounded-lg border border-line bg-white text-left text-ink ${
          compact ? "px-2 py-1.5 text-xs" : "px-3 py-2 text-sm"
        }`}
      >
        <span className="truncate">{selectedLabel}</span>
        <svg
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="m5 7.5 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-lg border border-line bg-white p-2 shadow-lg">
          <input
            ref={searchRef}
            id={`${id}-search`}
            type="search"
            aria-label={`Search ${label.toLocaleLowerCase()}`}
            aria-controls={`${id}-listbox`}
            placeholder={`Search ${label.toLocaleLowerCase()}...`}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                (filteredOptions.length > 0
                  ? document.getElementById(`${id}-option-${filteredOptions[0].value}`)
                  : firstOptionRef.current
                )?.focus();
              } else if (event.key === "Enter") {
                event.preventDefault();
                if (filteredOptions[0]) selectOption(filteredOptions[0].value);
                else selectOption("");
              }
            }}
            className={`w-full rounded-md border border-line bg-white text-ink placeholder:text-ink-faint focus:border-gold-500 focus:outline-none ${
              compact ? "px-2 py-1.5 text-[11px]" : "px-3 py-2 text-xs"
            }`}
          />
          <div
            id={`${id}-listbox`}
            role="listbox"
            aria-label={label}
            className="mt-1 max-h-56 overflow-y-auto"
          >
            <button
              ref={firstOptionRef}
              type="button"
              role="option"
              aria-selected={selectedValue === ""}
              onClick={() => selectOption("")}
              className="w-full rounded px-2 py-1.5 text-left text-xs text-ink-soft hover:bg-sand"
            >
              {emptyOptionLabel}
            </button>
            {filteredOptions.map((option) => (
              <button
                id={`${id}-option-${option.value}`}
                key={option.value}
                type="button"
                role="option"
                aria-selected={selectedValue === option.value}
                onClick={() => selectOption(option.value)}
                className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-sand ${
                  selectedValue === option.value ? "bg-sand font-medium text-navy-900" : "text-ink"
                }`}
              >
                <span className="truncate">{option.label}</span>
                {selectedValue === option.value && (
                  <span aria-hidden="true" className="text-gold-700">✓</span>
                )}
              </button>
            ))}
            {filteredOptions.length === 0 && (
              <p role="status" className="px-2 py-2 text-xs text-ink-faint">
                No matches found
              </p>
            )}
          </div>
          {addNewOption && (
            <div className="mt-2 border-t border-line pt-2">
              {addingNewOption ? (
                <div className="rounded-md border border-gold-500/40 bg-sand/50 p-3">
                  <label
                    htmlFor={`${id}-new-option`}
                    className="block text-xs font-semibold text-navy-900"
                  >
                    {addNewOption.label}
                  </label>
                  <input
                    ref={newOptionRef}
                    id={`${id}-new-option`}
                    value={newOptionDraft}
                    onChange={(event) => setNewOptionDraft(event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        commitNewOption();
                      }
                    }}
                    placeholder={addNewOption.placeholder}
                    className="mt-1.5 w-full rounded-md border border-line bg-white px-2.5 py-2 text-xs text-ink placeholder:text-ink-faint focus:border-gold-500 focus:outline-none"
                  />
                  <p className="mt-1.5 text-[11px] leading-4 text-ink-faint">
                    {addNewOption.helperText}
                  </p>
                  <div className="mt-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingNewOption(false);
                        setNewOptionDraft("");
                      }}
                      className="rounded-md border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink-soft hover:bg-sand"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!newOptionDraft.trim()}
                      onClick={commitNewOption}
                      className="rounded-md bg-navy-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Use {addNewOption.entityName}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-md border border-gold-500/30 bg-sand/40 p-2.5">
                  {newOptionName && (
                    <p className="mb-2 text-[11px] leading-4 text-ink-soft">
                      New {addNewOption.entityName} selected:{" "}
                      <span className="font-semibold text-navy-900">{newOptionName}</span>
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setNewOptionDraft(newOptionName);
                      setAddingNewOption(true);
                    }}
                    className="flex w-full items-center gap-2 text-left text-xs font-semibold text-navy-900 hover:text-gold-700"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-sm text-gold-700 shadow-sm"
                    >
                      +
                    </span>
                    {newOptionName
                      ? `Edit new ${addNewOption.entityName}`
                      : `Add new ${addNewOption.entityName}`}
                  </button>
                  {newOptionName && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewOptionName("");
                        setSelectedValue("");
                      }}
                      className="mt-2 text-[11px] text-ink-faint underline underline-offset-2 hover:text-navy-900"
                    >
                      Remove new {addNewOption.entityName}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
