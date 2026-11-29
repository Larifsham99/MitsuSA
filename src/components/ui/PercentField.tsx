import { useEffect, useState } from 'react';
import { parsePercent } from '@/core/finance/loan';
import { TextField } from './Field';

interface Props {
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  error?: string;
  hint?: string;
  required?: boolean;
  name?: string;
}

/** Percentage input (e.g. "2.88"). Emits a number; invalid text shows an error. */
export function PercentField({ label, value, onChange, error, hint, required, name }: Props) {
  const [text, setText] = useState(value?.toString() ?? '');
  const [localError, setLocalError] = useState<string>();
  useEffect(() => {
    if (parsePercent(text) !== (value ?? null)) setText(value?.toString() ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <TextField
      label={label}
      name={name}
      inputMode="decimal"
      placeholder="0.00"
      required={required}
      value={text}
      error={error ?? localError}
      hint={hint}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        if (!t.trim()) { setLocalError(undefined); onChange(undefined); return; }
        const v = parsePercent(t);
        if (v === null) setLocalError('Format peratus tidak sah (cth: 2.88)');
        else { setLocalError(undefined); onChange(v); }
      }}
    />
  );
}
