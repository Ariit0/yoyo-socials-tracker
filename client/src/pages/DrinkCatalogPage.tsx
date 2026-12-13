import React, { useEffect } from 'react';
import DrinkCatalogView from '../components/templates/DrinkCatalogView';
import { DrinkFormValues } from '../components/molecules/DrinkForm';
import { setError } from '../contexts/ErrorStore';
import { addToast } from '../contexts/ToastStore';
import { useDrinkCatalog, useDrinkSocials } from '../hooks/useDrinks';
import { CatalogDrink } from '../types';
import { SocialLink } from '../components/templates/DrinkCatalogView';

const DEFAULT_CURRENCY = 'AUD';

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

interface DrinkCatalogPageProps {
  onOpenSocial: (socialId: string) => void;
}

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Organiser page for the global drink catalog and links to each social's drinks (/drinks). */
const DrinkCatalogPage: React.FC<DrinkCatalogPageProps> = ({ onOpenSocial }) => {
  const { query, drinks, create, update } = useDrinkCatalog();
  const { query: socialsQuery, socials } = useDrinkSocials();

  useEffect(() => {
    if (socialsQuery.isError) setError(errorMessage(socialsQuery.error, 'Failed to load socials'));
  }, [socialsQuery.isError, socialsQuery.error]);

  useEffect(() => {
    if (query.isError) setError(errorMessage(query.error, 'Failed to load drinks'));
  }, [query.isError, query.error]);

  const handleCreate = async (values: DrinkFormValues): Promise<boolean> => {
    try {
      await create.mutateAsync(values);
      return true;
    } catch (err) {
      setError(errorMessage(err, 'Failed to add drink'));
      return false;
    }
  };

  const handleUpdate = async (drink: CatalogDrink, values: DrinkFormValues): Promise<boolean> => {
    try {
      await update.mutateAsync({ id: drink.id, input: values });
      return true;
    } catch (err) {
      setError(errorMessage(err, 'Failed to update drink'));
      return false;
    }
  };

  const handleRemove = (drink: CatalogDrink) => {
    update.mutate(
      { id: drink.id, input: { deletedUTC: new Date().toISOString() } },
      {
        onSuccess: () =>
          addToast({
            message: `Removed ${drink.name}`,
            undoLabel: 'Undo',
            variant: 'info',
            onUndo: () =>
              update.mutate(
                { id: drink.id, input: { deletedUTC: null } },
                { onError: (err) => setError(errorMessage(err, 'Failed to restore drink')) }
              ),
          }),
        onError: (err) => setError(errorMessage(err, 'Failed to remove drink')),
      }
    );
  };

  const handleToggleDefault = (drink: CatalogDrink) => {
    update.mutate(
      { id: drink.id, input: { isDefault: !drink.isDefault } },
      { onError: (err) => setError(errorMessage(err, 'Failed to update drink')) }
    );
  };

  // Upcoming socials first (soonest first), then past ones (most recent first).
  const today = todayLocal();
  const socialLinks: SocialLink[] = socials
    .map((s) => ({ id: s.id, name: s.name, date: s.date, upcoming: s.date >= today }))
    .sort((a, b) =>
      a.upcoming !== b.upcoming ? (a.upcoming ? -1 : 1) : a.upcoming ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
    );

  return (
    <DrinkCatalogView
      socials={socialLinks}
      onOpenSocial={onOpenSocial}
      drinks={drinks}
      loading={query.isLoading}
      creating={create.isPending}
      defaultCurrency={DEFAULT_CURRENCY}
      onCreate={handleCreate}
      onUpdate={handleUpdate}
      onRemove={handleRemove}
      onToggleDefault={handleToggleDefault}
    />
  );
};

export default DrinkCatalogPage;
