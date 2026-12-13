import React from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';

export interface TabBarItem<T extends string> {
  id: T;
  label: string;
}

interface TabBarProps<T extends string> {
  tabs: ReadonlyArray<TabBarItem<T>>;
  active: T;
  onChange: (tab: T) => void;
}

/** A row of tab buttons under a header; the active tab is the highlighted one. */
function TabBar<T extends string>({ tabs, active, onChange }: TabBarProps<T>): React.ReactElement {
  return (
    <Box className="tab-bar">
      {tabs.map((tab) => (
        <Button
          key={tab.id}
          size="sm"
          variant={active === tab.id ? 'primary' : 'secondary'}
          aria-current={active === tab.id ? 'page' : undefined}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </Button>
      ))}
    </Box>
  );
}

export default TabBar;
