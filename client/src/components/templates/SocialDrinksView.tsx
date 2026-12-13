import React from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import TabBar, { TabBarItem } from '../molecules/TabBar';
import Typography from '../atoms/Typography';
import { color } from '../../styles/tokens';

export type SocialDrinksTab = 'menu' | 'payments' | 'prep';

interface SocialDrinksViewProps {
  socialName: string;
  socialDate: string;
  currency: string;
  activeTab: SocialDrinksTab;
  onTabChange: (tab: SocialDrinksTab) => void;
  onOpenSocials: () => void;
  onOpenCatalog: () => void;
  menuSection: React.ReactNode;
  paymentsSection: React.ReactNode;
  /** The drink maker's queue. */
  prepSection: React.ReactNode;
}

const TABS: ReadonlyArray<TabBarItem<SocialDrinksTab>> = [
  { id: 'payments', label: 'Drink payments' },
  { id: 'prep', label: 'Prep' },
  { id: 'menu', label: 'Menu' },
];

/** One social's drinks screen: menu set-up, drink payments and the prep queue. */
const SocialDrinksView: React.FC<SocialDrinksViewProps> = ({
  socialName,
  socialDate,
  currency,
  activeTab,
  onTabChange,
  onOpenSocials,
  onOpenCatalog,
  menuSection,
  paymentsSection,
  prepSection,
}) => (
  <Box variant="card">
    <Box style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap' }}>
      <Box>
        <Typography variant="h2" spacing="xs">Drinks · {socialName}</Typography>
        <Typography style={{ color: color.textSecondary, fontSize: '0.9rem' }}>
          {socialDate} · prices in {currency}
        </Typography>
      </Box>
      <Box style={{ display: 'flex', gap: '0.5rem' }}>
        <Button variant="secondary" size="sm" onClick={onOpenSocials}>All socials</Button>
        <Button variant="secondary" size="sm" onClick={onOpenCatalog}>Drink catalog</Button>
      </Box>
    </Box>

    <TabBar tabs={TABS} active={activeTab} onChange={onTabChange} />

    {activeTab === 'menu' ? menuSection : activeTab === 'payments' ? paymentsSection : prepSection}
  </Box>
);

export default SocialDrinksView;
