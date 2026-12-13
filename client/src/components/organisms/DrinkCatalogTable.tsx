import React, { useState } from 'react';
import Badge from '../atoms/Badge';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import Typography from '../atoms/Typography';
import DrinkForm, { DrinkFormValues } from '../molecules/DrinkForm';
import { color } from '../../styles/tokens';
import { formatMinor } from '../../utils/money';
import { CatalogDrink } from '../../types';

interface DrinkCatalogTableProps {
  drinks: CatalogDrink[];
  onUpdate: (drink: CatalogDrink, values: DrinkFormValues) => Promise<boolean>;
  onRemove: (drink: CatalogDrink) => void;
}

/** Drinks first, then toppings; alphabetical within each. */
function sortDrinks(drinks: CatalogDrink[]): CatalogDrink[] {
  return [...drinks].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
}

const DrinkCatalogTable: React.FC<DrinkCatalogTableProps> = ({ drinks, onUpdate, onRemove }) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  if (drinks.length === 0) {
    return <Typography style={{ color: color.textSecondary }}>No drinks yet. Add one above.</Typography>;
  }

  return (
    <Box>
      {sortDrinks(drinks).map((drink) => (
        <Box
          key={drink.id}
          style={{ padding: '0.6rem 0', borderBottom: `1px solid ${color.borderSecondary}` }}
        >
          {editingId === drink.id ? (
            <DrinkForm
              idPrefix={`edit-${drink.id}`}
              currency={drink.currency}
              currencyEditable
              initial={drink}
              submitLabel="Save"
              busy={savingId === drink.id}
              onCancel={() => setEditingId(null)}
              onSubmit={async (values) => {
                setSavingId(drink.id);
                const ok = await onUpdate(drink, values);
                setSavingId(null);
                if (ok) setEditingId(null);
                return ok;
              }}
            />
          ) : (
            <Box style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <Typography variant="span" style={{ fontWeight: 600, flex: '1 1 10rem' }}>
                {drink.name}
              </Typography>
              <Badge variant={drink.kind === 'topping' ? 'warning' : 'info'}>
                {drink.kind === 'topping' ? 'Topping' : 'Drink'}
              </Badge>
              <Typography variant="span" style={{ minWidth: '5rem', textAlign: 'right' }}>
                {formatMinor(drink.priceMinor, drink.currency)}
              </Typography>
              <Button variant="icon" title="Edit" onClick={() => setEditingId(drink.id)}>
                <Typography variant="span" className="material-symbols-outlined">edit</Typography>
              </Button>
              <Button variant="iconDanger" title="Remove" onClick={() => onRemove(drink)}>
                <Typography variant="span" className="material-symbols-outlined">delete</Typography>
              </Button>
            </Box>
          )}
        </Box>
      ))}
    </Box>
  );
};

export default DrinkCatalogTable;
