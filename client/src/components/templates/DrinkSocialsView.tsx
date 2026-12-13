import React from 'react';
import Box from '../atoms/Box';
import Typography from '../atoms/Typography';
import DrinksSectionTabs, { DrinksSection } from '../molecules/DrinksSectionTabs';
import DrinkSocialList, { DrinkSocialListItem } from '../organisms/DrinkSocialList';

interface DrinkSocialsViewProps {
  socials: DrinkSocialListItem[];
  loading: boolean;
  onOpenSocial: (socialId: string) => void;
  onSectionChange: (section: DrinksSection) => void;
}

/** Drinks tab → Socials: every social's drinks at a glance; open one to manage it. */
const DrinkSocialsView: React.FC<DrinkSocialsViewProps> = ({ socials, loading, onOpenSocial, onSectionChange }) => (
  <Box>
    <DrinksSectionTabs active="socials" onChange={onSectionChange} />
    <Box variant="card">
      <Typography variant="h2" spacing="xs">Social drinks</Typography>
      <Typography spacing="md" style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>
        Open a social to set up its menu, track drink payments and work through the prep queue.
      </Typography>
      {loading ? (
        <Typography style={{ color: 'var(--color-text-secondary)' }}>Loading socials…</Typography>
      ) : (
        <DrinkSocialList socials={socials} onOpen={onOpenSocial} />
      )}
    </Box>
  </Box>
);

export default DrinkSocialsView;
