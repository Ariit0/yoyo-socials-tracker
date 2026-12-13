import React, { useEffect } from 'react';
import DrinkCatalogView from '../components/templates/DrinkCatalogView';
import { DrinkFormValues } from '../components/molecules/DrinkForm';
import { setError } from '../contexts/ErrorStore';
import { addToast } from '../contexts/ToastStore';
import { useDrinkCatalog } from '../hooks/useDrinks';
import { CatalogDrink } from '../types';
import { DrinksSection } from '../components/molecules/DrinksSectionTabs';

const DEFAULT_CURRENCY = 'AUD';

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

interface DrinkCatalogPageProps {
  onSectionChange: (section: DrinksSection) => void;
}

/** Organiser page for the global drink catalog (/drinks/catalog). */
const DrinkCatalogPage: React.FC<DrinkCatalogPageProps> = ({ onSectionChange }) => {
  const { query, drinks, create, update } = useDrinkCatalog();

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

  return (
    <DrinkCatalogView
      onSectionChange={onSectionChange}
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
