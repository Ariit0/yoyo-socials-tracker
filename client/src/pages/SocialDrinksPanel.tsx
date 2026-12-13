import React, { useEffect, useState } from 'react';
import SocialDrinkMenu, { MenuSourceSocial } from '../components/organisms/SocialDrinkMenu';
import DrinkOrderList from '../components/organisms/DrinkOrderList';
import { DrinkFormValues } from '../components/molecules/DrinkForm';
import { setError } from '../contexts/ErrorStore';
import { addToast } from '../contexts/ToastStore';
import { useDrinkCatalog, useSocialDrinkMenu, useSocialDrinkOrders } from '../hooks/useDrinks';
import { DrinkOrder, DrinkOrderStatus, SocialDrink, SocialSummary } from '../types';
import { ORDER_STATUS_LABEL } from '../utils/drinkOrderStatus';

const DEFAULT_CURRENCY = 'AUD';

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

interface SocialDrinksPanelProps {
  social: SocialSummary;
  allSocials: SocialSummary[];
}

/**
 * Data container for one social's drinks, rendered inside the organiser's expanded social
 * (SocialList's detail slot). Only mounted while expanded, so it fetches on demand.
 */
const SocialDrinksPanel: React.FC<SocialDrinksPanelProps> = ({ social, allSocials }) => {
  const currency = social.currency ?? DEFAULT_CURRENCY;
  const { query, menu, add, update, copyFrom } = useSocialDrinkMenu(social.id);
  const catalog = useDrinkCatalog();
  const orders = useSocialDrinkOrders(social.id);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (query.isError) setError(errorMessage(query.error, 'Failed to load the drinks menu'));
  }, [query.isError, query.error]);

  useEffect(() => {
    if (orders.query.isError) setError(errorMessage(orders.query.error, 'Failed to load drink orders'));
  }, [orders.query.isError, orders.query.error]);

  const drinkNames = new Map(menu.map((d) => [d.id, d.name]));

  const handleSetStatus = (order: DrinkOrder, status: DrinkOrderStatus) => {
    if (
      status === DrinkOrderStatus.refunded &&
      !window.confirm(`Mark ${order.attendeeName}'s order as refunded? This can't be undone.`)
    ) {
      return;
    }
    setUpdatingOrderId(order.id);
    orders.setStatus.mutate(
      { orderId: order.id, status },
      {
        onError: (err) =>
          setError(errorMessage(err, `Failed to mark the order ${ORDER_STATUS_LABEL[status].toLowerCase()}`)),
        onSettled: () => setUpdatingOrderId(null),
      }
    );
  };

  const copySources: MenuSourceSocial[] = allSocials
    .filter((s) => s.id !== social.id && (s.currency ?? DEFAULT_CURRENCY) === currency)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((s) => ({ id: s.id, name: s.name, date: s.date }));

  const busy = add.isPending || copyFrom.isPending;

  const handleAddFromCatalog = (catalogDrinkId: string) => {
    add.mutate({ catalogDrinkId }, { onError: (err) => setError(errorMessage(err, 'Failed to add drink')) });
  };

  const handleAddCustom = async (values: DrinkFormValues): Promise<boolean> => {
    try {
      await add.mutateAsync({ name: values.name, priceMinor: values.priceMinor, kind: values.kind });
      return true;
    } catch (err) {
      setError(errorMessage(err, 'Failed to add drink'));
      return false;
    }
  };

  const handleUpdate = async (drink: SocialDrink, values: DrinkFormValues): Promise<boolean> => {
    try {
      await update.mutateAsync({
        drinkId: drink.id,
        input: { name: values.name, priceMinor: values.priceMinor, kind: values.kind },
      });
      return true;
    } catch (err) {
      setError(errorMessage(err, 'Failed to update drink'));
      return false;
    }
  };

  const handleRemove = (drink: SocialDrink) => {
    update.mutate(
      { drinkId: drink.id, input: { deletedUTC: new Date().toISOString() } },
      {
        onSuccess: () =>
          addToast({
            message: `Removed ${drink.name} from the menu`,
            undoLabel: 'Undo',
            variant: 'info',
            onUndo: () =>
              update.mutate(
                { drinkId: drink.id, input: { deletedUTC: null } },
                { onError: (err) => setError(errorMessage(err, 'Failed to restore drink')) }
              ),
          }),
        onError: (err) => setError(errorMessage(err, 'Failed to remove drink')),
      }
    );
  };

  const handleCopyFrom = (fromSocialId: string) => {
    const source = copySources.find((s) => s.id === fromSocialId);
    const replace = menu.length > 0;
    if (
      replace &&
      !window.confirm(`Replace this social's ${menu.length}-drink menu with the menu from ${source?.name ?? 'that social'}?`)
    ) {
      return;
    }
    copyFrom.mutate(
      { fromSocialId, replace },
      {
        onSuccess: (copies) =>
          addToast({
            message:
              copies.length === 0
                ? `${source?.name ?? 'That social'} has no drinks to copy`
                : `Copied ${copies.length} drink${copies.length === 1 ? '' : 's'}`,
            variant: copies.length === 0 ? 'warning' : 'success',
          }),
        onError: (err) => setError(errorMessage(err, 'Failed to copy menu')),
      }
    );
  };

  return (
    <>
      <SocialDrinkMenu
        socialId={social.id}
        currency={currency}
        menu={menu}
        catalog={catalog.drinks}
        copySources={copySources}
        loading={query.isLoading}
        busy={busy}
        onAddFromCatalog={handleAddFromCatalog}
        onAddCustom={handleAddCustom}
        onUpdate={handleUpdate}
        onRemove={handleRemove}
        onCopyFrom={handleCopyFrom}
      />
      <DrinkOrderList
        orders={orders.orders}
        drinkNames={drinkNames}
        currency={currency}
        loading={orders.query.isLoading}
        updatingId={updatingOrderId}
        onSetStatus={handleSetStatus}
      />
    </>
  );
};

export default SocialDrinksPanel;
