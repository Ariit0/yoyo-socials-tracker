import React from 'react';

export interface ShuttleMascotProps {
  /** Width and height in px. */
  size?: number;
  /**
   * `running`: runs in place all the time (e.g. while loading).
   * `idle`: stands still, and runs while it or its parent element is hovered.
   */
  motion?: 'running' | 'idle';
  className?: string;
}

/**
 * The app's mascot: a shuttlecock with legs. The cork is its head, the feather skirt its body.
 * Decorative (hidden from screen readers). Drawn in SVG and animated in CSS
 * (`.shuttle-mascot*` in styles.css); it stands still when the visitor prefers reduced motion.
 */
const ShuttleMascot: React.FC<ShuttleMascotProps> = ({ size = 64, motion = 'running', className = '' }) => (
  <svg
    className={`shuttle-mascot shuttle-mascot--${motion} ${className}`.trim()}
    viewBox="0 0 64 64"
    width={size}
    height={size}
    aria-hidden="true"
    focusable="false"
  >
    <ellipse className="shuttle-mascot__shadow" cx="33" cy="58" rx="11" ry="1.8" />

    <g className="shuttle-mascot__speed">
      <line x1="4" y1="24" x2="12" y2="24" />
      <line x1="2" y1="33" x2="11" y2="33" />
      <line x1="5" y1="42" x2="12" y2="42" />
    </g>

    {/* Leans forward (to the right), the way it runs. */}
    <g transform="rotate(8 32 44)">
      <g className="shuttle-mascot__bob">
        <path className="shuttle-mascot__leg shuttle-mascot__leg--back" d="M29 44 L29 53 L32.5 53" />
        <path className="shuttle-mascot__leg shuttle-mascot__leg--front" d="M35 44 L35 53 L38.5 53" />

        {/* Feather skirt, widest at the bottom, with a scalloped hem. */}
        <path
          className="shuttle-mascot__skirt"
          d="M25.5 21 L38.5 21 L46 43 Q43.25 46 40.5 43 Q37.75 46 35 43 Q32 46 29 43 Q26.25 46 23.5 43 Q20.75 46 18 43 Z"
        />
        <path className="shuttle-mascot__feathers" d="M29 21 L25 43 M32 21 L32 43 M35 21 L39 43" />
        <path className="shuttle-mascot__band" d="M24.5 21 L39.5 21 L39 24 L25 24 Z" />

        {/* Cork head with an eye, looking where it is going. */}
        <path className="shuttle-mascot__cork" d="M24.5 21 A7.5 7.5 0 0 1 39.5 21 Z" />
        <circle className="shuttle-mascot__eye" cx="35.5" cy="16" r="1.3" />
      </g>
    </g>
  </svg>
);

export default ShuttleMascot;
