import { useEffect, useState } from 'react';
import { parseRM, senToInput, type Sen } from '@/core/money';
import { TextField } from './Field';

interface Props {
  label: string;
  value: Sen | undefined;
  onChange: (sen: Sen | undefined) => void;
  required?: boolean;
  error?: string;
  hint?: string;
  name?: string;
}

/** RM input that emits integer sen. Invalid text keeps the last valid value and shows an error. */
export function MoneyField({ label, value, onChange, required, error, hint, name }: Props) {
  const [text, setText] = useState(senToInput(value));
  const [localError, setLocalError] = useState<string>();

  useEffect(() => {
    // Sync when parent changes the value externally.
    if (parseRM(text) !== (value ?? null)) setText(senToInput(value));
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
        if (t.trim() === '') {
          setLocalError(undefined);
          onChange(undefined);
          return;
        }
        const sen = parseRM(t);
        if (sen === null || sen < 0) setLocalError('Format RM tidak sah (cth: 98800.00)');
        else {
          setLocalError(undefined);
          onChange(sen);
        }
      }}
    />
  );
}
