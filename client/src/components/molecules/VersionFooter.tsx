import React from 'react';
import Box from '../atoms/Box';
import Typography from '../atoms/Typography';

export interface VersionFooterProps {
  version: string;
}

/** Small app version line at the bottom of every page, to check which build is deployed. */
const VersionFooter: React.FC<VersionFooterProps> = ({ version }) => (
  <Box style={{ textAlign: 'center', padding: '1.5rem 0 1rem' }}>
    <Typography variant="span" style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
      v{version}
    </Typography>
  </Box>
);

export default VersionFooter;
