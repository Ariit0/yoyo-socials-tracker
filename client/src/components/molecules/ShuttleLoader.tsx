import React from 'react';
import Box from '../atoms/Box';
import ShuttleMascot from '../atoms/ShuttleMascot';
import Typography from '../atoms/Typography';

export interface ShuttleLoaderProps {
  /** Announced to screen readers and shown under the mascot. */
  label?: string;
}

/** Loading indicator: the shuttle mascot running in place, over a label. */
const ShuttleLoader: React.FC<ShuttleLoaderProps> = ({ label = 'Loading…' }) => (
  <Box className="shuttle-loader" role="status">
    <ShuttleMascot motion="running" />
    <Typography variant="span" className="shuttle-loader__label">
      {label}
    </Typography>
  </Box>
);

export default ShuttleLoader;
