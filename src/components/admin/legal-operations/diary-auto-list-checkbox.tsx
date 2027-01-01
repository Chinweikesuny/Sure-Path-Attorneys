"use client";

export function DiaryAutoListCheckbox({
  defaultChecked,
  label,
}: {
  defaultChecked: boolean;
  label: string;
}) {
  return (
    <input
      type="checkbox"
      name="listed"
      aria-label={label}
      defaultChecked={defaultChecked}
      onChange={(event) => {
        event.currentTarget.form?.requestSubmit();
      }}
      className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-navy-900"
    />
  );
}
