import React from 'react';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';
import { color } from '../../styles/tokens';

export type SocialDrinksTab = 'menu' | 'payments' | 'breakdown';

interface SocialDrinksViewProps {
  socialName: string;
  socialDate: string;
  currency: string;
  activeTab: SocialDrinksTab;
  onTabChange: (tab: SocialDrinksTab) => void;
  onBack: () => void;
  onOpenCatalog: () => void;
  menuSection: React.ReactNode;
  paymentsSection: React.ReactNode;
  breakdownSection: React.ReactNode;
}

const TABS: Array<{ id: SocialDrinksTab; label: string }> = [
  { id: 'menu', label: 'Menu' },
  { id: 'payments', label: 'Drink payments' },
  { id: 'breakdown', label: 'Cost breakdown' },
];

/** One social's drinks screen: menu set-up, drink payments and per-attendee cost breakdown. */
const SocialDrinksView: React.FC<SocialDrinksViewProps> = ({
  socialName,
  socialDate,
  currency,
  activeTab,
  onTabChange,
  onBack,
  onOpenCatalog,
  menuSection,
  paymentsSection,
  breakdownSection,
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
        <Button variant="secondary" size="sm" onClick={onBack}>← Dashboard</Button>
        <Button variant="secondary" size="sm" onClick={onOpenCatalog}>Drink catalog</Button>
      </Box>
    </Box>

    <Box style={{ display: 'flex', gap: '0.4rem', margin: '1rem 0', borderBottom: `1px solid ${color.borderSecondary}`, paddingBottom: '0.5rem', flexWrap: 'wrap' }}>
      {TABS.map((tab) => (
        <Button
          key={tab.id}
          size="sm"
          variant={activeTab === tab.id ? 'primary' : 'secondary'}
          onClick={() => onTabChange(tab.id)}
        >
          {tab.label}
        </Button>
      ))}
    </Box>

    {activeTab === 'menu' ? menuSection : activeTab === 'payments' ? paymentsSection : breakdownSection}
  </Box>
);

export default SocialDrinksView;
