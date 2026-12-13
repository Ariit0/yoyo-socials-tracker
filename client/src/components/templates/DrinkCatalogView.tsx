import React from 'react';
import Box from '../atoms/Box';
import Typography from '../atoms/Typography';
import DrinkForm, { DrinkFormValues } from '../molecules/DrinkForm';
import DrinksSectionTabs, { DrinksSection } from '../molecules/DrinksSectionTabs';
import DrinkCatalogTable from '../organisms/DrinkCatalogTable';
import { color } from '../../styles/tokens';
import { CatalogDrink } from '../../types';

interface DrinkCatalogViewProps {
  onSectionChange: (section: DrinksSection) => void;
  drinks: CatalogDrink[];
  loading: boolean;
  creating: boolean;
  defaultCurrency: string;
  onCreate: (values: DrinkFormValues) => Promise<boolean>;
  onUpdate: (drink: CatalogDrink, values: DrinkFormValues) => Promise<boolean>;
  onRemove: (drink: CatalogDrink) => void;
  onToggleDefault: (drink: CatalogDrink) => void;
}

const DrinkCatalogView: React.FC<DrinkCatalogViewProps> = ({
  onSectionChange,
  drinks,
  loading,
  creating,
  defaultCurrency,
  onCreate,
  onUpdate,
  onRemove,
  onToggleDefault,
}) => (
  <Box>
    <DrinksSectionTabs active="catalog" onChange={onSectionChange} />
    <Box variant="card">
      <Typography variant="h2" spacing="xs">Drink catalog</Typography>
      <Typography spacing="md" style={{ color: color.textSecondary, fontSize: '0.9rem' }}>
        Your reusable drink list. Add drinks from here to a social's menu; the menu keeps the price
        at the time it was added, so editing a price here doesn't change existing menus. Starred
        drinks are defaults: tick "Add default drinks" when creating a social to put them on its menu.
      </Typography>
      <DrinkForm
        idPrefix="new-catalog-drink"
        currency={defaultCurrency}
        currencyEditable
        submitLabel="Add drink"
        busy={creating}
        onSubmit={onCreate}
      />
    </Box>
    <Box variant="card">
      <Typography variant="h3" spacing="sm">
        Drinks ({drinks.length})
      </Typography>
      {loading ? (
        <Typography style={{ color: color.textSecondary }}>Loading drinks…</Typography>
      ) : (
        <DrinkCatalogTable drinks={drinks} onUpdate={onUpdate} onRemove={onRemove} onToggleDefault={onToggleDefault} />
      )}
    </Box>
  </Box>
);

export default DrinkCatalogView;
