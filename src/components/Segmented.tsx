import React from 'react';

export interface SegOption { value: string; label: string; }

export default function Segmented({ options, value, onChange, ariaLabel }: {
  options: SegOption[]; value: string; onChange: (v: string) => void; ariaLabel?: string;
}) {
  return (
    <div className="seg" role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
