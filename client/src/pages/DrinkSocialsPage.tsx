import React, { useEffect } from 'react';
import DrinkSocialsView from '../components/templates/DrinkSocialsView';
import { DrinksSection } from '../components/molecules/DrinksSectionTabs';
import { DrinkSocialListItem } from '../components/organisms/DrinkSocialList';
import { setError } from '../contexts/ErrorStore';
import { useDrinkSocials } from '../hooks/useDrinks';

interface DrinkSocialsPageProps {
  onOpenSocial: (socialId: string) => void;
  onSectionChange: (section: DrinksSection) => void;
}

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Drinks tab → Socials (/drinks): each social's drinks summary, linking to its drinks page. */
const DrinkSocialsPage: React.FC<DrinkSocialsPageProps> = ({ onOpenSocial, onSectionChange }) => {
  const { query, socials } = useDrinkSocials();

  useEffect(() => {
    if (query.isError) setError(query.error instanceof Error ? query.error.message : 'Failed to load socials');
  }, [query.isError, query.error]);

  // Upcoming socials first (soonest first), then past ones (most recent first).
  const today = todayLocal();
  const items: DrinkSocialListItem[] = socials
    .map((s) => ({ ...s, upcoming: s.date >= today }))
    .sort((a, b) =>
      a.upcoming !== b.upcoming ? (a.upcoming ? -1 : 1) : a.upcoming ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
    );

  return (
    <DrinkSocialsView
      socials={items}
      loading={query.isLoading}
      onOpenSocial={onOpenSocial}
      onSectionChange={onSectionChange}
    />
  );
};

export default DrinkSocialsPage;
