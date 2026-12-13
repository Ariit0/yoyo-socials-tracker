import React, { useState } from 'react';
import Badge from '../atoms/Badge';
import Box from '../atoms/Box';
import Button from '../atoms/Button';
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
  onAddFromCatalog: (catalogDrinkId: string) => void;
  onAddCustom: (values: DrinkFormValues) => Promise<boolean>;
  onUpdate: (drink: SocialDrink, values: DrinkFormValues) => Promise<boolean>;
  onRemove: (drink: SocialDrink) => void;
  onCopyFrom: (fromSocialId: string) => void;
}

const sectionTitle: React.CSSProperties = { fontSize: '0.95rem', marginTop: '1rem' };
const muted: React.CSSProperties = { color: color.textSecondary, fontSize: '0.85rem' };

function sortDrinks<T extends { kind: string; name: string }>(drinks: T[]): T[] {
  return [...drinks].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
}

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

  const onMenu = new Set(menu.map((d) => d.catalogDrinkId).filter((id): id is string => id !== null));
  const addable = sortDrinks(catalog.filter((d) => d.currency === currency && !onMenu.has(d.id)));
  const otherCurrencyCount = catalog.filter((d) => d.currency !== currency).length;

  return (
    <Box>
      <Typography variant="h3" spacing="xs" style={{ fontSize: '1.05rem' }}>
        Menu ({menu.length})
      </Typography>
      <Typography spacing="sm" style={muted}>
        Prices in {currency}. Players order from this menu with their private link.
      </Typography>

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
                      <Typography variant="span" style={{ fontWeight: 600, flex: '1 1 10rem' }}>
                        {drink.name}
                      </Typography>
                      {drink.catalogDrinkId === null && <Badge variant="info">Custom</Badge>}
                      <Typography variant="span" style={{ minWidth: '4.5rem', textAlign: 'right' }}>
                        {kind === 'topping' ? '+' : ''}
                        {formatMinor(drink.priceMinor, drink.currency)}
                      </Typography>
                      <Button variant="icon" title="Edit" onClick={() => setEditingId(drink.id)} disabled={busy}>
                        <Typography variant="span" className="material-symbols-outlined">edit</Typography>
                      </Button>
                      <Button variant="iconDanger" title="Remove from menu" onClick={() => onRemove(drink)} disabled={busy}>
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
        <Box style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {addable.map((drink) => (
            <Button
              key={drink.id}
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => onAddFromCatalog(drink.id)}
            >
              + {drink.name}{drink.kind === 'topping' ? ' (topping)' : ''} · {formatMinor(drink.priceMinor, drink.currency)}
            </Button>
          ))}
        </Box>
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
