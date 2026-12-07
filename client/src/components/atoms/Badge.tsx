import React from 'react';
import { PricingMode } from '../../types';
import { formatCurrency } from '../../utils/format';

export interface BadgeProps {
  mode: PricingMode;
  price?: number;
}

const Badge: React.FC<BadgeProps> = ({ mode, price }) => {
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
};

export default Badge;
