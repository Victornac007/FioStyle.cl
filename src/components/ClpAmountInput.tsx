import { useEffect, useState } from 'react';
import { formatClpInputValue, parseClpInput } from '../utils/storeLogic';

interface ClpAmountInputProps {
  id?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  required?: boolean;
  allowEmptyZero?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export function ClpAmountInput({
  id,
  value,
  onChange,
  min = 0,
  required = false,
  allowEmptyZero = false,
  placeholder,
  ariaLabel,
  className = '',
}: ClpAmountInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatClpInputValue(value, allowEmptyZero));

  useEffect(() => {
    if (!focused) {
      setDraft(formatClpInputValue(value, allowEmptyZero));
    }
  }, [value, allowEmptyZero, focused]);

  const applyValidity = (el: HTMLInputElement, rawText: string, numericVal: number) => {
    if (required && !rawText.replace(/\D+/g, '')) {
      el.setCustomValidity('Ingresa un monto en pesos chilenos.');
      return;
    }
    if (min > 0 && rawText.replace(/\D+/g, '') !== '' && numericVal < min) {
      el.setCustomValidity(`El valor mínimo permitido es ${formatClpInputValue(min)}.`);
      return;
    }
    el.setCustomValidity('');
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      required={required}
      value={draft}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={(e) => {
        setFocused(true);
        e.currentTarget.setCustomValidity('');
      }}
      onChange={(e) => {
        const cleanedRaw = e.target.value.replace(/[^0-9.,$\s]/g, '');
        const parsed = parseClpInput(cleanedRaw);
        setDraft(cleanedRaw);
        applyValidity(e.currentTarget, cleanedRaw, parsed);
        onChange(parsed);
      }}
      onBlur={(e) => {
        setFocused(false);
        const parsed = parseClpInput(draft);
        setDraft(formatClpInputValue(parsed, allowEmptyZero));
        applyValidity(e.currentTarget, draft, parsed);
      }}
      className={className}
    />
  );
}
