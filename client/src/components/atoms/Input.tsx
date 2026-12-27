import React from 'react';

export interface InputProps {
  type?: 'text' | 'password' | 'email' | 'number' | 'tel' | 'time';
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
  required?: boolean;
  autoComplete?: string;
  className?: string;
}

const Input: React.FC<InputProps> = ({
  type = 'text',
  value,
  onChange,
  placeholder,
  id,
  required,
  autoComplete,
  className = '',
}) => {
  return (
    <input
      id={id}
      type={type}
      className={`text-input ${className}`.trim()}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      autoComplete={autoComplete}
    />
  );
};

export default Input;
