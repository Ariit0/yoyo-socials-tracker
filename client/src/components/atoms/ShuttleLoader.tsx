import React from 'react';

export interface ShuttleLoaderProps {
  /** Announced to screen readers and shown under the runner. */
  label?: string;
}

/**
 * Loading indicator: a shuttlecock with legs, running in place. The cork is its head, the
 * feather skirt its body. Animated in CSS (`.shuttle-loader*` in styles.css); still when the
 * visitor prefers reduced motion.
 */
const ShuttleLoader: React.FC<ShuttleLoaderProps> = ({ label = 'Loading…' }) => (
  <span className="shuttle-loader" role="status">
    <svg className="shuttle-loader__svg" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <ellipse className="shuttle-loader__shadow" cx="33" cy="58" rx="11" ry="1.8" />

      <g className="shuttle-loader__speed">
        <line x1="4" y1="24" x2="12" y2="24" />
        <line x1="2" y1="33" x2="11" y2="33" />
        <line x1="5" y1="42" x2="12" y2="42" />
      </g>

      {/* Leans forward (to the right), the way it runs. */}
      <g transform="rotate(8 32 44)">
        <g className="shuttle-loader__bob">
          <path className="shuttle-loader__leg shuttle-loader__leg--back" d="M29 44 L29 53 L32.5 53" />
          <path className="shuttle-loader__leg shuttle-loader__leg--front" d="M35 44 L35 53 L38.5 53" />

          {/* Feather skirt, widest at the bottom, with a scalloped hem. */}
          <path
            className="shuttle-loader__skirt"
            d="M25.5 21 L38.5 21 L46 43 Q43.25 46 40.5 43 Q37.75 46 35 43 Q32 46 29 43 Q26.25 46 23.5 43 Q20.75 46 18 43 Z"
          />
          <path className="shuttle-loader__feathers" d="M29 21 L25 43 M32 21 L32 43 M35 21 L39 43" />
          <path className="shuttle-loader__band" d="M24.5 21 L39.5 21 L39 24 L25 24 Z" />

          {/* Cork head with an eye, looking where it is going. */}
          <path className="shuttle-loader__cork" d="M24.5 21 A7.5 7.5 0 0 1 39.5 21 Z" />
          <circle className="shuttle-loader__eye" cx="35.5" cy="16" r="1.3" />
        </g>
      </g>
    </svg>
    <span className="shuttle-loader__label">{label}</span>
  </span>
);

export default ShuttleLoader;
