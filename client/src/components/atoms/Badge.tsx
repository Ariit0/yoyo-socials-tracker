import React from 'react';
import { PricingMode } from '../../types';
import { formatCurrency } from '../../utils/format';

type BadgeVariant = 'success' | 'danger' | 'warning' | 'info';

export interface BadgeProps {
  mode?: PricingMode;
  price?: number;
  variant?: BadgeVariant;
  children?: React.ReactNode;
}

const variantToClass: Record<BadgeVariant, string> = {
  success: 'badge-green',
  danger: 'badge-red',
  warning: 'badge-orange',
  info: 'badge-blue',
};

const Badge: React.FC<BadgeProps> = ({ mode, price, variant, children }) => {
  if (mode) {
    const isFixed = mode === 'fixed';
    const label = isFixed
      ? `Fixed ${formatCurrency(price ?? 0)}`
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
