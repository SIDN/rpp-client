import { useEffect, useRef } from "react";

/** The checkbox in a table header that selects every row; it is half checked when only some rows are. */
export function SelectAllBox({ checked, some, label, onChange }: { checked: boolean; some: boolean; label: string; onChange(checked: boolean): void }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (box.current) box.current.indeterminate = some && !checked;
  }, [some, checked]);
  return <input ref={box} type="checkbox" className="size-4 accent-primary" aria-label={label} checked={checked} onChange={(event) => onChange(event.target.checked)} />;
}
