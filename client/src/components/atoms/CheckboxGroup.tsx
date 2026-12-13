import React from 'react';

export interface CheckboxOption {
  label: string;
  value: string;
}

export interface CheckboxGroupProps {
  options: CheckboxOption[];
  /** Selected values, in any order. */
  values: string[];
  onChange: (values: string[]) => void;
  className?: string;
}

/** A set of checkboxes; reports the selected values in option order. */
const CheckboxGroup: React.FC<CheckboxGroupProps> = ({ options, values, onChange, className = '' }) => (
  <div className={`radio-select ${className}`.trim()}>
    {options.map((option) => (
      <label key={option.value} className="radio-select-option">
        <input
          type="checkbox"
          value={option.value}
          checked={values.includes(option.value)}
          onChange={(e) => {
            const next = e.target.checked
              ? [...values, option.value]
              : values.filter((v) => v !== option.value);
            onChange(options.map((o) => o.value).filter((v) => next.includes(v)));
          }}
        />
        <span className="radio-select-label">{option.label}</span>
      </label>
    ))}
  </div>
);

export default CheckboxGroup;
