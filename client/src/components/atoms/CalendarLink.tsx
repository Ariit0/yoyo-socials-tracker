import React from 'react';

export interface CalendarLinkProps {
  href: string;
  /** Filename to save as (e.g. an .ics file). When set the link downloads instead of opening a tab. */
  download?: string;
  label: string;
  /** Material Symbols icon name. */
  icon?: string;
  /** Small pill (inline next to text) instead of the regular button size. */
  compact?: boolean;
  /** Hover tooltip, e.g. when the event's timing isn't spelled out nearby. */
  title?: string;
}

/** Calendar-coloured link button: downloads an event file (`download`) or opens `href` in a new tab. */
const CalendarLink: React.FC<CalendarLinkProps> = ({
  href,
  download,
  label,
  icon = 'calendar_add_on',
  compact = false,
  title,
}) => (
  <a
    href={href}
    title={title}
    {...(download ? { download } : { target: '_blank', rel: 'noopener noreferrer' })}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: compact ? '4px' : '6px',
      padding: compact ? '4px 10px' : '8px 16px',
      borderRadius: compact ? '20px' : '6px',
      background: 'var(--color-calendar)',
      color: 'var(--color-text-white)',
      textDecoration: 'none',
      fontSize: compact ? '0.78rem' : '0.875rem',
      fontWeight: 600,
      whiteSpace: 'nowrap',
    }}
  >
    <span className="material-symbols-outlined" style={{ fontSize: compact ? '16px' : '18px' }}>
      {icon}
    </span>
    {label}
  </a>
);

export default CalendarLink;
