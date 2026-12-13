import React from 'react';
import TabBar, { TabBarItem } from './TabBar';

export type DrinksSection = 'socials' | 'catalog';

const SECTIONS: ReadonlyArray<TabBarItem<DrinksSection>> = [
  { id: 'socials', label: 'Socials' },
  { id: 'catalog', label: 'Catalog' },
];

/** The Drinks tab's two screens: each social's drinks, and the shared catalog. */
const DrinksSectionTabs: React.FC<{ active: DrinksSection; onChange: (section: DrinksSection) => void }> = ({
  active,
  onChange,
}) => <TabBar tabs={SECTIONS} active={active} onChange={onChange} />;

export default DrinksSectionTabs;
