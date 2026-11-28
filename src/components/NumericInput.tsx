import React, { useEffect, useState } from 'react';

interface NumericInputProps {
  id?: string;
  value: number;
  onChange: (nextValue: number) => void;
  min?: number;
  max?: number;
  step?: number | string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  title?: string;
  placeholder?: string;
  fallbackOnEmpty?: number;
}

export function NumericInput({
  id,
  value,
  onChange,
  min = 0,
  max,
  step = 'any',
  disabled = false,
  className = '',
  ariaLabel,
  title,
  placeholder,
  fallbackOnEmpty,
}: NumericInputProps) {
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState<string>(() => String(value));

  useEffect(() => {
    if (!focused) {
      setText(Number.isFinite(value) ? String(value) : '0');
    }
  }, [value, focused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setText(raw);

    const normalized = raw.replace(',', '.').trim();
    if (normalized === '' || normalized === '-' || normalized === '.') {
      if (min <= 0) {
        onChange(0);
      }
      return;
    }

    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) return;

    // While typing, push live update as soon as the value reaches min (prevents transient division spikes on e.g. intervalKm while typing "4" on the way to "40000")
    if (parsed >= min && (max === undefined || parsed <= max)) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const normalized = text.replace(',', '.').trim();
    let parsed = Number(normalized);

    if (normalized === '' || !Number.isFinite(parsed)) {
      parsed = fallbackOnEmpty !== undefined ? fallbackOnEmpty : min;
    }

    if (parsed < min) parsed = min;
    if (max !== undefined && parsed > max) parsed = max;

    onChange(parsed);
    setText(String(parsed));
  };

  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      aria-label={ariaLabel}
      title={title}
      placeholder={placeholder}
      value={focused ? text : Number.isFinite(value) ? String(value) : ''}
      onFocus={() => {
        setFocused(true);
        setText(Number.isFinite(value) ? String(value) : '');
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
}
