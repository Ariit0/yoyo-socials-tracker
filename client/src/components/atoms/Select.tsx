import React from 'react';

export interface SelectOption {
  label: string;
  value: string;
}

export interface SelectProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  /** Shown first with value '' (e.g. "Choose a social…"). */
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}

const Select: React.FC<SelectProps> = ({ options, value, onChange, placeholder, id, disabled, className = '' }) => (
  <select
    id={id}
    className={`text-input select-input ${className}`.trim()}
    value={value}
    disabled={disabled}
    onChange={(e) => onChange(e.target.value)}
  >
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((option) => (
      <option key={option.value} value={option.value}>
        {option.label}
      </option>
    ))}
  </select>
);

export default Select;
