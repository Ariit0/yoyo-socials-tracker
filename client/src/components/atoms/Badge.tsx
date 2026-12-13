import React from 'react';
import { PricingMode } from '../../types';
import { formatMinor } from '../../utils/money';

type BadgeVariant = 'success' | 'danger' | 'warning' | 'info';

export interface BadgeProps {
  mode?: PricingMode;
  /** Fixed price per person, in minor units of `currency`. */
  priceMinor?: number;
  currency?: string;
  variant?: BadgeVariant;
  children?: React.ReactNode;
}

const variantToClass: Record<BadgeVariant, string> = {
  success: 'badge-green',
  danger: 'badge-red',
  warning: 'badge-orange',
  info: 'badge-blue',
};

const Badge: React.FC<BadgeProps> = ({ mode, priceMinor, currency = 'AUD', variant, children }) => {
  if (mode) {
    const isFixed = mode === 'fixed';
    const label = isFixed
      ? `Fixed ${formatMinor(priceMinor ?? 0, currency)}`
      : 'Distributed';

    return (
      <span
        className={`badge ${isFixed ? 'badge-purple' : 'badge-blue'}`}
        style={{ whiteSpace: 'nowrap' }}
      >
        {label}
      </span>
    );
  }

  if (variant) {
    return <span className={`badge ${variantToClass[variant]}`}>{children}</span>;
  }

  return null;
};

export default Badge;
