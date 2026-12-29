import { QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addMenuDrink,
  cancelMyOrder,
  copySocialMenu,
  createCatalogDrink,
  CreateCatalogDrinkInput,
  CreateMenuDrinkInput,
  getPublicMenu,
  listCatalogDrinks,
  listDrinkSocials,
  listMyOrders,
  listSocialMenu,
  listSocialOrders,
  placeOrder,
  PlaceOrderInput,
  updateCatalogDrink,
  UpdateCatalogDrinkInput,
  updateMenuDrink,
  UpdateDrinkInput,
  updateOrderStatus,
  setOrderPrepared,
} from '../api';
import { CatalogDrink, DrinkOrder, DrinkOrderStatus, DrinkSocial, SocialDrink } from '../types';
import { isOpenOrder } from '../utils/drinkOrderStatus';

// Query keys. Every drinks key starts with 'drinks' so one invalidation can refresh them all.
export const drinkKeys = {
  all: ['drinks'] as const,
  // Under ['socials'] so the dashboard's social mutations (which invalidate that prefix) refresh it.
  socials: ['socials', 'drinks'] as const,
  catalog: ['drinks', 'catalog'] as const,
  menu: (socialId: string) => ['drinks', 'menu', socialId] as const,
  orders: (socialId: string) => ['drinks', 'orders', socialId] as const,
  publicMenu: (socialId: string) => ['drinks', 'public', socialId, 'menu'] as const,
  myOrders: (socialId: string, token: string | null) => ['drinks', 'public', socialId, 'orders', token] as const,
};

/** Items with `deletedUTC` set are hidden: the server lists only live items. */
function applyPatch<T extends { id: string; deletedUTC?: string | null }>(
  items: T[] | undefined,
  id: string,
  patch: Partial<T>
): T[] {
  return (items ?? [])
    .map((item) => (item.id === id ? { ...item, ...patch } : item))
    .filter((item) => !item.deletedUTC);
}

/**
 * Optimistic-update helpers shared by the mutations below: snapshot the cached list,
 * apply `update`, and restore the snapshot if the request fails.
 */
function useOptimisticList<T>(key: QueryKey) {
  const queryClient = useQueryClient();
  return {
    queryClient,
    async apply(update: (old: T[] | undefined) => T[]) {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<T[]>(key);
      queryClient.setQueryData<T[]>(key, update);
      return { previous };
    },
    rollback(ctx: { previous: T[] | undefined } | undefined) {
      if (ctx) queryClient.setQueryData<T[]>(key, ctx.previous);
    },
    invalidate() {
      return queryClient.invalidateQueries({ queryKey: key });
    },
  };
}

// ─── Organiser: socials list for the drinks pages ───

/** Socials with only what the drinks pages need; works for the admin and drinks-only logins. */
export function useDrinkSocials() {
  const query = useQuery({ queryKey: drinkKeys.socials, queryFn: listDrinkSocials });
  return { query, socials: query.data ?? [] };
}

// ─── Organiser: catalog ───

export function useDrinkCatalog() {
  const key = drinkKeys.catalog;
  const list = useOptimisticList<CatalogDrink>(key);
  const query = useQuery({ queryKey: key, queryFn: listCatalogDrinks });

  const create = useMutation({
    mutationFn: (input: CreateCatalogDrinkInput) => createCatalogDrink(input),
    onSuccess: (drink) => list.queryClient.setQueryData<CatalogDrink[]>(key, (old) => [...(old ?? []), drink]),
    onSettled: () => list.invalidate(),
  });

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCatalogDrinkInput }) => updateCatalogDrink(id, input),
    onMutate: ({ id, input }) => list.apply((old) => applyPatch(old, id, input)),
    onError: (_err, _vars, ctx) => list.rollback(ctx),
    onSettled: () => list.invalidate(),
  });

  return { query, drinks: query.data ?? [], create, update };
}

// ─── Organiser: one social's menu ───

export function useSocialDrinkMenu(socialId: string) {
  const key = drinkKeys.menu(socialId);
  const list = useOptimisticList<SocialDrink>(key);
  const query = useQuery({ queryKey: key, queryFn: () => listSocialMenu(socialId) });

  const add = useMutation({
    mutationFn: (input: CreateMenuDrinkInput) => addMenuDrink(socialId, input),
    onSuccess: (drink) => list.queryClient.setQueryData<SocialDrink[]>(key, (old) => [...(old ?? []), drink]),
    onSettled: () => list.invalidate(),
  });

  // Several drinks go one at a time: each is a separate read-modify-write of the menu file. If one
  // fails, those before it stay done, and the refetch shows how far it got.
  const addMany = useMutation({
    mutationFn: async (catalogDrinkIds: string[]) => {
      for (const catalogDrinkId of catalogDrinkIds) await addMenuDrink(socialId, { catalogDrinkId });
    },
    onSettled: () => list.invalidate(),
  });

  /** Take drinks off the menu, or put removed ones back. */
  const setRemoved = useMutation({
    mutationFn: async ({ drinkIds, removed }: { drinkIds: string[]; removed: boolean }) => {
      const deletedUTC = removed ? new Date().toISOString() : null;
      for (const drinkId of drinkIds) await updateMenuDrink(socialId, drinkId, { deletedUTC });
    },
    onMutate: ({ drinkIds, removed }) =>
      list.apply((old) => (removed ? (old ?? []).filter((d) => !drinkIds.includes(d.id)) : old ?? [])),
    onError: (_err, _vars, ctx) => list.rollback(ctx),
    onSettled: () => list.invalidate(),
  });

  const update = useMutation({
    mutationFn: ({ drinkId, input }: { drinkId: string; input: UpdateDrinkInput }) =>
      updateMenuDrink(socialId, drinkId, input),
    onMutate: ({ drinkId, input }) => list.apply((old) => applyPatch(old, drinkId, input)),
    onError: (_err, _vars, ctx) => list.rollback(ctx),
    onSettled: () => list.invalidate(),
  });

  const copyFrom = useMutation({
    mutationFn: ({ fromSocialId, replace }: { fromSocialId: string; replace?: boolean }) =>
      copySocialMenu(socialId, fromSocialId, replace),
    onSettled: () => list.invalidate(),
  });

  return { query, menu: query.data ?? [], add, addMany, setRemoved, update, copyFrom };
}

// ─── Organiser: one social's orders ───

/** Mirrors the server: marking paid remembers the payment mode, un-marking forgets it. */
function withStatus(order: DrinkOrder, status: DrinkOrderStatus): DrinkOrder {
  if (status === DrinkOrderStatus.paid && isOpenOrder(order.status)) return { ...order, status, paidFrom: order.status };
  if (order.status === DrinkOrderStatus.paid && isOpenOrder(status)) {
    const { paidFrom: _dropped, ...rest } = order;
    return { ...rest, status };
  }
  return { ...order, status };
}

/** `pollMs`: how often to refetch (players order while the organiser watches; the prep queue wants it sooner). */
export function useSocialDrinkOrders(socialId: string, pollMs = 30_000) {
  const key = drinkKeys.orders(socialId);
  const list = useOptimisticList<DrinkOrder>(key);
  const query = useQuery({ queryKey: key, queryFn: () => listSocialOrders(socialId), refetchInterval: pollMs });

  const setStatus = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: DrinkOrderStatus }) =>
      updateOrderStatus(socialId, orderId, status),
    onMutate: ({ orderId, status }) =>
      list.apply((old) => (old ?? []).map((o) => (o.id === orderId ? withStatus(o, status) : o))),
    onError: (_err, _vars, ctx) => list.rollback(ctx),
    onSettled: () => list.invalidate(),
  });

  const setPrepared = useMutation({
    mutationFn: ({ orderId, prepared }: { orderId: string; prepared: boolean }) =>
      setOrderPrepared(socialId, orderId, prepared),
    onMutate: ({ orderId, prepared }) =>
      list.apply((old) =>
        (old ?? []).map((o) =>
          o.id === orderId ? { ...o, preparedUTC: prepared ? o.preparedUTC ?? new Date().toISOString() : null } : o
        )
      ),
    onError: (_err, _vars, ctx) => list.rollback(ctx),
    onSettled: () => list.invalidate(),
  });

  return { query, orders: query.data ?? [], setStatus, setPrepared };
}

// ─── Public: a player's view (menu + their group's orders) ───

/** `token` is the player's return-link token; order queries are disabled without it (and everything without a socialId). */
export function usePublicDrinks(socialId: string, token: string | null) {
  const ordersKey = drinkKeys.myOrders(socialId, token);
  const list = useOptimisticList<DrinkOrder>(ordersKey);

  const menuQuery = useQuery({
    queryKey: drinkKeys.publicMenu(socialId),
    queryFn: () => getPublicMenu(socialId),
    enabled: Boolean(socialId),
  });
  const ordersQuery = useQuery({
    queryKey: ordersKey,
    queryFn: () => (token ? listMyOrders(socialId, token) : Promise.resolve([])),
    enabled: Boolean(socialId && token),
  });

  const order = useMutation({
    mutationFn: (input: PlaceOrderInput) => {
      if (!token) return Promise.reject(new Error('Register first to order drinks'));
      return placeOrder(socialId, token, input);
    },
    onSuccess: (created) => list.queryClient.setQueryData<DrinkOrder[]>(ordersKey, (old) => [...(old ?? []), created]),
    onSettled: () => list.invalidate(),
  });

  const cancel = useMutation({
    mutationFn: (orderId: string) => {
      if (!token) return Promise.reject(new Error('Register first to manage drinks'));
      return cancelMyOrder(socialId, token, orderId);
    },
    onMutate: (orderId) =>
      list.apply((old) =>
        (old ?? []).map((o) => (o.id === orderId ? { ...o, status: DrinkOrderStatus.cancelled } : o))
      ),
    onError: (_err, _vars, ctx) => list.rollback(ctx),
    onSettled: () => list.invalidate(),
  });

  return {
    menuQuery,
    ordersQuery,
    menu: menuQuery.data ?? [],
    orders: ordersQuery.data ?? [],
    order,
    cancel,
  };
}
