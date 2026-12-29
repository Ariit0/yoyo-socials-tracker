import React, { useState } from 'react';
import Badge from '../atoms/Badge';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
import CheckboxGroup from '../atoms/CheckboxGroup';
import Select from '../atoms/Select';
import Typography from '../atoms/Typography';
import DrinkForm, { DrinkFormValues } from '../molecules/DrinkForm';
import { color } from '../../styles/tokens';
import { formatMinor } from '../../utils/money';
import { CatalogDrink, SocialDrink } from '../../types';

export interface MenuSourceSocial {
  id: string;
  name: string;
  date: string;
}

interface SocialDrinkMenuProps {
  socialId: string;
  currency: string; // the social's currency: every menu price is in it
  menu: SocialDrink[];
  catalog: CatalogDrink[];
  /** Other socials in the same currency, newest first, to copy a menu from. */
  copySources: MenuSourceSocial[];
  loading: boolean;
  busy: boolean;
  /** Resolves true once all are added. */
  onAddFromCatalog: (catalogDrinkIds: string[]) => Promise<boolean>;
  onAddCustom: (values: DrinkFormValues) => Promise<boolean>;
  onUpdate: (drink: SocialDrink, values: DrinkFormValues) => Promise<boolean>;
  /** Resolves true once all are removed. */
  onRemove: (drinks: SocialDrink[]) => Promise<boolean>;
  onCopyFrom: (fromSocialId: string) => void;
}

const sectionTitle: React.CSSProperties = { fontSize: '0.95rem', marginTop: '1rem' };
const muted: React.CSSProperties = { color: color.textSecondary, fontSize: '0.85rem' };

function sortDrinks<T extends { kind: string; name: string }>(drinks: T[]): T[] {
  return [...drinks].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
}

/** Select all / Deselect all, and the action for the selected drinks. */
const SelectionBar: React.FC<{
  selectedCount: number;
  totalCount: number;
  busy: boolean;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  children: React.ReactNode;
}> = ({ selectedCount, totalCount, busy, onSelectAll, onDeselectAll, children }) => (
  <Box style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', margin: '0.5rem 0' }}>
    <Button variant="secondary" size="sm" disabled={busy || selectedCount === totalCount} onClick={onSelectAll}>
      Select all
    </Button>
    <Button variant="secondary" size="sm" disabled={busy || selectedCount === 0} onClick={onDeselectAll}>
      Deselect all
    </Button>
    {children}
  </Box>
);

const SocialDrinkMenu: React.FC<SocialDrinkMenuProps> = ({
  socialId,
  currency,
  menu,
  catalog,
  copySources,
  loading,
  busy,
  onAddFromCatalog,
  onAddCustom,
  onUpdate,
  onRemove,
  onCopyFrom,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addingCustom, setAddingCustom] = useState(false);
  const [copySource, setCopySource] = useState('');
  const [menuSelection, setMenuSelection] = useState<string[]>([]); // menu drink ids, to remove
  const [catalogSelection, setCatalogSelection] = useState<string[]>([]); // catalog drink ids, to add

  const onMenu = new Set(menu.map((d) => d.catalogDrinkId).filter((id): id is string => id !== null));
  const addable = sortDrinks(catalog.filter((d) => d.currency === currency && !onMenu.has(d.id)));
  // Only what is still listed: drinks can come and go while they're selected.
  const selectedOnMenu = menu.filter((d) => menuSelection.includes(d.id));
  const selectedToAdd = addable.map((d) => d.id).filter((id) => catalogSelection.includes(id));
  const otherCurrencyCount = catalog.filter((d) => d.currency !== currency).length;

  return (
    <Box>
      <Typography variant="h3" spacing="xs" style={{ fontSize: '1.05rem' }}>
        Menu ({menu.length})
      </Typography>
      <Typography spacing="sm" style={muted}>
        Prices in {currency}. Players order from this menu with their private link.
      </Typography>

      {menu.length > 0 && (
        <SelectionBar
          selectedCount={selectedOnMenu.length}
          totalCount={menu.length}
          busy={busy}
          onSelectAll={() => setMenuSelection(menu.map((d) => d.id))}
          onDeselectAll={() => setMenuSelection([])}
        >
          <Button
            variant="danger"
            size="sm"
            disabled={busy || selectedOnMenu.length === 0}
            onClick={async () => {
              if (await onRemove(selectedOnMenu)) setMenuSelection([]);
            }}
          >
            Remove selected ({selectedOnMenu.length})
          </Button>
        </SelectionBar>
      )}

      {loading ? (
        <Typography style={muted}>Loading menu…</Typography>
      ) : menu.length === 0 ? (
        <Typography style={muted}>No drinks on this social's menu yet.</Typography>
      ) : (
        (['drink', 'topping'] as const).map((kind) => {
          const items = sortDrinks(menu.filter((d) => d.kind === kind));
          return (
            <Box key={kind} style={{ marginBottom: '0.75rem' }}>
              <Typography variant="h4" spacing="xs" style={{ fontSize: '0.9rem', color: color.textSecondary }}>
                {kind === 'drink' ? `Drinks (${items.length})` : `Toppings — add-ons to a drink (${items.length})`}
              </Typography>
              {items.length === 0 && (
                <Typography style={muted}>{kind === 'drink' ? 'No drinks yet.' : 'No toppings yet.'}</Typography>
              )}
              {items.map((drink) => (
                <Box key={drink.id} style={{ padding: '0.45rem 0', borderBottom: `1px solid ${color.borderSecondary}` }}>
                  {editingId === drink.id ? (
                    <DrinkForm
                      idPrefix={`menu-${drink.id}`}
                      currency={currency}
                      initial={drink}
                      submitLabel="Save"
                      busy={busy}
                      onCancel={() => setEditingId(null)}
                      onSubmit={async (values) => {
                        const ok = await onUpdate(drink, values);
                        if (ok) setEditingId(null);
                        return ok;
                      }}
                    />
                  ) : (
                    <Box style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                      <CheckboxGroup
                        className="menu-checkbox"
                        options={[{ value: drink.id, label: drink.name }]}
                        values={menuSelection.includes(drink.id) ? [drink.id] : []}
                        onChange={(values) =>
                          setMenuSelection((prev) => [...prev.filter((id) => id !== drink.id), ...values])
                        }
                      />
                      {drink.catalogDrinkId === null && <Badge variant="info">Custom</Badge>}
                      <Typography variant="span" style={{ minWidth: '4.5rem', textAlign: 'right' }}>
                        {kind === 'topping' ? '+' : ''}
                        {formatMinor(drink.priceMinor, drink.currency)}
                      </Typography>
                      <Button variant="icon" title="Edit" onClick={() => setEditingId(drink.id)} disabled={busy}>
                        <Typography variant="span" className="material-symbols-outlined">edit</Typography>
                      </Button>
                      <Button variant="iconDanger" title="Remove from menu" onClick={() => void onRemove([drink])} disabled={busy}>
                        <Typography variant="span" className="material-symbols-outlined">delete</Typography>
                      </Button>
                    </Box>
                  )}
                </Box>
              ))}
            </Box>
          );
        })
      )}

      <Typography variant="h4" spacing="xs" style={sectionTitle}>Add from catalog</Typography>
      {addable.length === 0 ? (
        <Typography style={muted}>
          {catalog.length === 0
            ? 'Your catalog is empty. Add drinks on the Drinks page.'
            : 'Every catalog drink in this currency is already on the menu.'}
        </Typography>
      ) : (
        <>
          <SelectionBar
            selectedCount={selectedToAdd.length}
            totalCount={addable.length}
            busy={busy}
            onSelectAll={() => setCatalogSelection(addable.map((d) => d.id))}
            onDeselectAll={() => setCatalogSelection([])}
          >
            <Button
              size="sm"
              disabled={busy || selectedToAdd.length === 0}
              onClick={async () => {
                if (await onAddFromCatalog(selectedToAdd)) setCatalogSelection([]);
              }}
            >
              Add selected ({selectedToAdd.length})
            </Button>
          </SelectionBar>
          <CheckboxGroup
            className="checkbox-chips"
            options={addable.map((drink) => ({
              value: drink.id,
              label: `${drink.name}${drink.kind === 'topping' ? ' (topping)' : ''} · ${formatMinor(drink.priceMinor, drink.currency)}`,
            }))}
            values={selectedToAdd}
            onChange={setCatalogSelection}
          />
        </>
      )}
      {otherCurrencyCount > 0 && (
        <Typography style={{ ...muted, marginTop: '0.35rem' }}>
          {otherCurrencyCount} catalog drink{otherCurrencyCount === 1 ? ' is' : 's are'} priced in another
          currency and can't be added here.
        </Typography>
      )}

      <Typography variant="h4" spacing="xs" style={sectionTitle}>Custom drink</Typography>
      {addingCustom ? (
        <DrinkForm
          idPrefix={`custom-${socialId}`}
          currency={currency}
          submitLabel="Add to menu"
          busy={busy}
          onCancel={() => setAddingCustom(false)}
          onSubmit={async (values) => {
            const ok = await onAddCustom(values);
            if (ok) setAddingCustom(false);
            return ok;
          }}
        />
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setAddingCustom(true)} disabled={busy}>
          Add a one-off drink
        </Button>
      )}

      <Typography variant="h4" spacing="xs" style={sectionTitle}>Copy another social's menu</Typography>
      {copySources.length === 0 ? (
        <Typography style={muted}>No other socials in {currency}.</Typography>
      ) : (
        <Box style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <Select
            id={`copy-menu-${socialId}`}
            placeholder="Choose a social…"
            value={copySource}
            onChange={setCopySource}
            options={copySources.map((s) => ({ value: s.id, label: `${s.name} (${s.date})` }))}
            disabled={busy}
          />
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || !copySource}
            onClick={() => {
              onCopyFrom(copySource);
              setCopySource('');
            }}
          >
            Copy menu
          </Button>
        </Box>
      )}
    </Box>
  );
};

export default SocialDrinkMenu;
