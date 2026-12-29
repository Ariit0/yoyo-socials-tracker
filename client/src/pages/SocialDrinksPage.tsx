import React, { useEffect, useState } from 'react';
import SocialDrinkMenu, { MenuSourceSocial } from '../components/organisms/SocialDrinkMenu';
import DrinkOrderList from '../components/organisms/DrinkOrderList';
import DrinkPrepList from '../components/organisms/DrinkPrepList';
import SocialDrinksView, { SocialDrinksTab } from '../components/templates/SocialDrinksView';
import Box from '../components/atoms/Box';
import Typography from '../components/atoms/Typography';
import { DrinkFormValues } from '../components/molecules/DrinkForm';
import { setError } from '../contexts/ErrorStore';
import { addToast } from '../contexts/ToastStore';
import { useDrinkCatalog, useDrinkSocials, useSocialDrinkMenu, useSocialDrinkOrders } from '../hooks/useDrinks';
import { DrinkOrder, DrinkOrderStatus, DrinkSocial, SocialDrink } from '../types';
import { ORDER_STATUS_LABEL } from '../utils/drinkOrderStatus';

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

interface SocialDrinksPageProps {
  socialId: string;
  onNavigate: (path: string) => void;
}

/** Organiser page for one social's drinks (/drinks/:socialId). Works for the drinks-only login. */
const SocialDrinksPage: React.FC<SocialDrinksPageProps> = ({ socialId, onNavigate }) => {
  const { query, socials: allSocials } = useDrinkSocials();

  useEffect(() => {
    if (query.isError) setError(errorMessage(query.error, 'Failed to load socials'));
  }, [query.isError, query.error]);

  const social = allSocials.find((s) => s.id === socialId);
  if (!social) {
    return (
      <Box variant="card">
        <Typography>{query.isLoading ? 'Loading social…' : 'Social not found.'}</Typography>
      </Box>
    );
  }
  return <SocialDrinks social={social} allSocials={allSocials} onNavigate={onNavigate} />;
};

const SocialDrinks: React.FC<{
  social: DrinkSocial;
  allSocials: DrinkSocial[];
  onNavigate: (path: string) => void;
}> = ({ social, allSocials, onNavigate }) => {
  const [tab, setTab] = useState<SocialDrinksTab>('payments');
  const currency = social.currency;
  const { query, menu, add, addMany, setRemoved, update, copyFrom } = useSocialDrinkMenu(social.id);
  const catalog = useDrinkCatalog();
  // The prep queue refreshes faster so new orders reach the drink maker quickly.
  const orders = useSocialDrinkOrders(social.id, tab === 'prep' ? 10_000 : 30_000);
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
    const previous = order.status;
    orders.setStatus.mutate(
      { orderId: order.id, status },
      {
        // Cancelled orders drop out of the list, so the toast is the way back.
        onSuccess: () => {
          if (status !== DrinkOrderStatus.cancelled) return;
          addToast({
            message: `Cancelled ${order.attendeeName}'s order`,
            undoLabel: 'Undo',
            variant: 'info',
            onUndo: () =>
              orders.setStatus.mutate(
                { orderId: order.id, status: previous },
                { onError: (err) => setError(errorMessage(err, 'Failed to restore the order')) }
              ),
          });
        },
        onError: (err) =>
          setError(errorMessage(err, `Failed to mark the order ${ORDER_STATUS_LABEL[status].toLowerCase()}`)),
        onSettled: () => setUpdatingOrderId(null),
      }
    );
  };

  const copySources: MenuSourceSocial[] = allSocials
    .filter((s) => s.id !== social.id && s.currency === currency)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((s) => ({ id: s.id, name: s.name, date: s.date }));

  const busy = add.isPending || addMany.isPending || setRemoved.isPending || copyFrom.isPending;

  const handleAddFromCatalog = async (catalogDrinkIds: string[]): Promise<boolean> => {
    try {
      await addMany.mutateAsync(catalogDrinkIds);
      return true;
    } catch (err) {
      setError(errorMessage(err, 'Failed to add drinks'));
      return false;
    }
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

  const handleRemove = async (drinks: SocialDrink[]): Promise<boolean> => {
    const drinkIds = drinks.map((d) => d.id);
    try {
      await setRemoved.mutateAsync({ drinkIds, removed: true });
    } catch (err) {
      setError(errorMessage(err, 'Failed to remove drinks'));
      return false;
    }
    addToast({
      message: `Removed ${drinks.length === 1 ? drinks[0].name : `${drinks.length} drinks`} from the menu`,
      undoLabel: 'Undo',
      variant: 'info',
      onUndo: () =>
        setRemoved.mutate(
          { drinkIds, removed: false },
          { onError: (err) => setError(errorMessage(err, 'Failed to restore drinks')) }
        ),
    });
    return true;
  };

  const handleSetPrepared = (order: DrinkOrder, prepared: boolean) => {
    setUpdatingOrderId(order.id);
    orders.setPrepared.mutate(
      { orderId: order.id, prepared },
      {
        onError: (err) => setError(errorMessage(err, prepared ? 'Failed to mark the drink made' : 'Failed to update the drink')),
        onSettled: () => setUpdatingOrderId(null),
      }
    );
  };

  const handleMarkAllPaid = async (attendeeName: string, openOrders: DrinkOrder[]) => {
    if (!window.confirm(`Mark all ${openOrders.length} of ${attendeeName}'s open drink orders as paid?`)) return;
    setUpdatingOrderId(openOrders[0].id);
    try {
      // One at a time: each is a separate read-modify-write of the orders file.
      for (const order of openOrders) {
        await orders.setStatus.mutateAsync({ orderId: order.id, status: DrinkOrderStatus.paid });
      }
    } catch (err) {
      setError(errorMessage(err, 'Failed to mark drinks paid'));
    } finally {
      setUpdatingOrderId(null);
    }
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
    <SocialDrinksView
      socialName={social.name}
      socialDate={social.date}
      currency={currency}
      activeTab={tab}
      onTabChange={setTab}
      onOpenSocials={() => onNavigate('/drinks')}
      onOpenCatalog={() => onNavigate('/drinks/catalog')}
      menuSection={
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
      }
      paymentsSection={
        <DrinkOrderList
          orders={orders.orders}
          drinkNames={drinkNames}
          currency={currency}
          loading={orders.query.isLoading}
          updatingId={updatingOrderId}
          onSetStatus={handleSetStatus}
          onMarkAllPaid={(name, open) => void handleMarkAllPaid(name, open)}
        />
      }
      prepSection={
        <DrinkPrepList
          orders={orders.orders}
          drinkNames={drinkNames}
          loading={orders.query.isLoading}
          updatingId={updatingOrderId}
          onSetPrepared={handleSetPrepared}
        />
      }
    />
  );
};

export default SocialDrinksPage;
