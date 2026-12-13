import React from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';

/**
 * A list of rows, composed from parts:
 *
 *   <List>
 *     <List.Header count={2} first>Upcoming</List.Header>
 *     <List.Item onClick={open} title="Open Friday social" className="my-row-layout">…</List.Item>
 *   </List>
 *
 * Rows get the table look (padding, divider, hover). A clickable item is a real <button>
 * (keyboard accessible) with a chevron, so its content must be inline: spans, not Box.
 * Lay a row's content out with your own class on the item (e.g. a grid).
 */
const List = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <Box className={`list ${className}`.trim()}>{children}</Box>
);

interface ListHeaderProps {
  children: React.ReactNode;
  /** Shown as a pill after the title. */
  count?: number;
  /** The list's first header: no space above it. */
  first?: boolean;
}

/** A group heading that divides the list (e.g. Upcoming / Past). */
const ListHeader = ({ children, count, first = false }: ListHeaderProps) => (
  // Margin goes inline: Typography's inline `margin: 0` would override a class.
  <Typography variant="h4" className="list-header" style={{ marginTop: first ? 0 : '1.75rem' }}>
    {children}
    {count !== undefined && (
      <Typography variant="span" className="list-header-count">{count}</Typography>
    )}
  </Typography>
);

interface ListItemProps {
  children: React.ReactNode;
  /** Makes the whole row a button. */
  onClick?: () => void;
  /** Tooltip and accessible hint for a clickable row, e.g. "Open Friday social". */
  title?: string;
  className?: string;
}

/** One row. Clickable when given onClick. */
const ListItem = ({ children, onClick, title, className = '' }: ListItemProps) =>
  onClick ? (
    <Button variant="row" className={`list-item list-item--clickable ${className}`.trim()} title={title} onClick={onClick}>
      {children}
      <Typography variant="span" className="material-symbols-outlined list-item-chevron" aria-hidden="true">
        chevron_right
      </Typography>
    </Button>
  ) : (
    <Box className={`list-item ${className}`.trim()}>{children}</Box>
  );

List.Header = ListHeader;
List.Item = ListItem;

export default List;
