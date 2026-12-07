import React from 'react';

export type BoxVariant = 'card' | 'note' | 'preview' | 'stat' | 'plain';

interface BoxProps {
  children: React.ReactNode;
  variant?: BoxVariant;
  className?: string;
  style?: React.CSSProperties;
}

const variantStyles: Record<BoxVariant, React.CSSProperties> = {
  card: {
    background: '#ffffff',
    border: '1px solid #e5e7eb',
    borderRadius: '10px',
    padding: '1.25rem',
    marginBottom: '1rem',
  },
  note: {
    background: '#fffbeb',
    border: '1px solid #fde68a',
    borderRadius: '8px',
    padding: '0.55rem 0.75rem',
    marginBottom: '0.85rem',
    fontSize: '0.86rem',
  },
  preview: {
    background: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    padding: '0.75rem 0.9rem',
    margin: '0.9rem 0',
    fontSize: '0.88rem',
  },
  stat: {
    background: '#ffffff',
    border: '1px solid #e5e7eb',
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
}) => {
  return (
    <div
      className={`box box-${variant} ${className}`.trim()}
      style={{ ...variantStyles[variant], ...style }}
    >
      {children}
    </div>
  );
};

export default Box;
