import React from 'react';

export interface IconProps {
  /** Material Symbols name, e.g. "palette" (https://fonts.google.com/icons). */
  name: string;
  /** Size in px. */
  size?: number;
  className?: string;
}

/** A decorative Material Symbols icon, hidden from screen readers: pair it with a text label. */
const Icon: React.FC<IconProps> = ({ name, size, className = '' }) => (
  <span
    className={`material-symbols-outlined ${className}`.trim()}
    style={size ? { fontSize: `${size}px` } : undefined}
    aria-hidden="true"
  >
    {name}
  </span>
);

export default Icon;
