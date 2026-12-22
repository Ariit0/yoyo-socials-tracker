import React from 'react';

export type BoxVariant = 'card' | 'note' | 'preview' | 'stat' | 'plain';

interface BoxProps {
  children: React.ReactNode;
  variant?: BoxVariant;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  role?: React.AriaRole;
  /** Accessible name, e.g. for a role="listbox" container. */
  ariaLabel?: string;
}

const variantStyles: Record<BoxVariant, React.CSSProperties> = {
  card: {
    background: 'var(--color-bg-surface)',
    border: '1px solid var(--color-border-secondary)',
    borderRadius: '10px',
    padding: '1.25rem',
    marginBottom: '1rem',
  },
  note: {
    background: 'var(--color-amber-bg)',
    border: '1px solid var(--color-border-warning)',
    borderRadius: '8px',
    padding: '0.55rem 0.75rem',
    marginBottom: '0.85rem',
    fontSize: '0.86rem',
  },
  preview: {
    background: 'var(--color-bg-slate)',
    border: '1px solid var(--color-border-slate)',
    borderRadius: '8px',
    padding: '0.75rem 0.9rem',
    margin: '0.9rem 0',
    fontSize: '0.88rem',
  },
  stat: {
    background: 'var(--color-bg-surface)',
    border: '1px solid var(--color-border-secondary)',
    borderRadius: '10px',
    padding: '1rem 1.25rem',
  },
  plain: {},
};

const Box: React.FC<BoxProps> = ({
  children,
  variant = 'plain',
  className = '',
  style,
  id,
  role,
  ariaLabel,
}) => {
  return (
    <div
      id={id}
      role={role}
      aria-label={ariaLabel}
      className={`box box-${variant} ${className}`.trim()}
      style={{ ...variantStyles[variant], ...style }}
    >
      {children}
    </div>
  );
};

export default Box;
