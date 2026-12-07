import React from 'react';

export type TypographyVariant = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p' | 'span';

export type TypographySpacing = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SPACING_MAP: Record<TypographySpacing, React.CSSProperties['marginBottom']> = {
  none: 0,
  xs: '0.25rem',
  sm: '0.5rem',
  md: '0.75rem',
  lg: '1rem',
  xl: '1.5rem',
};

const DEFAULT_SPACING: Record<TypographyVariant, TypographySpacing> = {
  h1: 'md',
  h2: 'md',
  h3: 'xs',
  h4: 'none',
  h5: 'none',
  h6: 'none',
  p: 'sm',
  span: 'none',
};

export interface TypographyProps extends React.HTMLAttributes<HTMLElement> {
  variant?: TypographyVariant;
  spacing?: TypographySpacing;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  as?: TypographyVariant;
}

const Typography: React.FC<TypographyProps> = ({
  variant = 'p',
  spacing = 'none',
  className = '',
  style,
  children,
  as,
  ...rest
}) => {
  const Tag = (as || variant) as React.ElementType;
  const marginBottom = SPACING_MAP[spacing];

  return (
    <Tag
      className={`typography typography--${variant} ${className}`.trim()}
      style={{
        margin: 0,
        marginBottom,
        ...style,
      }}
      {...rest}
    >
      {children}
    </Tag>
  );
};

export default Typography;
