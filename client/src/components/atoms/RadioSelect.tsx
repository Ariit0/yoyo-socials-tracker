import React from 'react';

export interface RadioOption {
  label: string;
  value: string;
}

export interface RadioSelectProps {
  options: RadioOption[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

const RadioSelect: React.FC<RadioSelectProps> = ({
  options,
  value,
  onChange,
  className = '',
}) => {
  return (
    <div className={`radio-select ${className}`.trim()}>
      {options.map((option) => (
        <label key={option.value} className="radio-select-option">
          <input
            type="radio"
            name={className}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          <span className="radio-select-label">{option.label}</span>
        </label>
      ))}
    </div>
  );
};

export default RadioSelect;
