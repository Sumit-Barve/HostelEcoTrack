import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as secure from 'expo-secure-store';
import { randomUUID } from 'expo-crypto';
import { authenticate, client, ExpiredSession, USE_MOCK } from '../lib/api';
import { MOCK_USERS, MOCK_BINS, MOCK_CLEANINGS, MOCK_FOOD } from '../lib/mockData';
import {
  User,
  Leader,
  Wallet,
  Pickup,
  Receipt,
  Batch,
  batch,
  busyInSlot,
  Cleaning,
  FoodItem,
  Bin,
  Booking,
  Demo,
  profile,
  demoSchema,
  session,
  emailAddress,
  validName,
  validateCleaning,
  check,
  ownerId,
  role,
} from '../lib/models';
export type { User, Cleaning, FoodItem, Bin, Booking } from '../lib/models';

const demoKey = 'wastesmart.vesitdev.demo.v1';
const liveKey = 'wastesmart.vesitdev.live.v1';
const passwordKey = (id: string) => demoKey + '.' + id;
const canonicalRoom = (room: string) => room.trim().replace(/ +/g, ' ').toUpperCase();
const initialDemo = () =>
  demoSchema.parse({
    users: MOCK_USERS,
    bins: MOCK_BINS,
    cleanings: MOCK_CLEANINGS,
    foodItems: MOCK_FOOD,
    bookings: [],
    active: null,
  });
const empty = {
  leaders: [],
  receipts: [],
  wallet: null,
  user: null,
  token: null,
  bins: [],
  cleanings: [],
  foodItems: [],
  bookings: [],
};
type Result = { success: true; token?: string } | { success: false; error: string };
type Action = Promise<Result>;
interface Store {
  leaders: Leader[];
  wallet: Wallet | null;
  receipts: Receipt[];
  serverTask(fn: (api: ReturnType<typeof client>) => Promise<void>): Action;
  loadRoster(job: Cleaning): Action;
  submitCleaning(id: string): Action;
  giveFeedback(id: string, rating: number, comment: string): Action;
  resolveCleaning(id: string): Action;
  user: User | null;
  token: string | null;
  bins: Bin[];
  cleanings: Cleaning[];
  foodItems: FoodItem[];
  bookings: Booking[];
  isMockMode: boolean;
  ready: boolean;
  loading: boolean;
  busy: boolean;
  error: string | null;
  loadStoredAuth(): Promise<void>;
  login(email: string, password: string): Action;
  register(name: string, email: string, password: string, role: User['role'], team?: Batch): Action;
  logout(): Action;
  resetDemo(): Action;
  fetchGlobalData(): Promise<void>;
  simulateBins(): Action;
  bookCleaning(room: string, date: string, slot: string): Action;
  updateCleaningStatus(id: string, status: 'Allotted' | 'Rejected', staff?: string): Action;
  postFoodItem(
    title: string,
    description: string,
    price: number,
    pickup?: Pickup,
    editing?: FoodItem,
  ): Action;
  deleteFoodItem(id: string): Action;
  reserveFood(item: FoodItem, quantity?: number): Action;
}

function visible(d: Demo) {
  const user = d.users.find((u) => u.id === d.active);
  if (!user) return empty;
  const housing = user.role === 'Warden' || user.role === 'Hosteller';
  return {
    leaders:
      user.role === 'Warden'
        ? d.users.flatMap(({ id, name, role, batch }) =>
            role === 'StaffLeader' && batch ? [{ id, name, batch }] : [],
          )
        : [],
    user,
    token: null,
    bins: housing ? d.bins : [],
    cleanings:
      user.role === 'Warden'
        ? d.cleanings
        : user.role === 'Hosteller'
          ? d.cleanings.filter((c) => ownerId(c.hostellerId) === user.id)
          : user.role === 'StaffLeader'
            ? d.cleanings.filter((c) => c.leaderId === user.id)
            : [],
    foodItems:
      user.role === 'MessAdmin'
        ? d.foodItems.filter((f) => ownerId(f.messAdminId) === user.id)
        : user.role === 'NonHosteller'
          ? d.foodItems
          : [],
    bookings: d.bookings.filter((b) => b.userId === user.id),
  };
}
function message(e: unknown) {
  return e instanceof Error ? e.message : 'Operation failed. Please retry.';
}

export function createAppStore() {
  return create<Store>((set, get) => {
    let demo = initialDemo();
    let revision = 0;
    let refreshAfterWrite = false;
    let restoring = false;
    let storageReady = false;

    // Write one snapshot before changing what users see. Reject racing mutations.
    async function save(next: Demo) {
      check(USE_MOCK, 'Demo storage unavailable.');
      const validated = demoSchema.parse(next);
      await AsyncStorage.setItem(demoKey, JSON.stringify(validated));
      demo = validated;
      storageReady = true;
      set(visible(demo));
    }
    async function failed(e: unknown) {
      if (e instanceof ExpiredSession) {
        set({ ...empty, error: e.message });
        try {
          await secure.deleteItemAsync(liveKey);
        } catch {
          set({ error: 'Session expired. Local session removal failed.' });
        }
      }
      return message(e);
    }
    async function run(fn: () => Promise<void | string>, recovery = false): Action {
      if (!get().ready || get().busy)
        return { success: false, error: 'Please wait and try again.' };
      if (!storageReady && !recovery)
        return { success: false, error: 'Storage unavailable. Retry loading first.' };
      revision++;
      set({ busy: true, loading: false });
      try {
        const token = await fn();
        return token ? { success: true, token } : { success: true };
      } catch (e) {
        return { success: false, error: await failed(e) };
      } finally {
        set({ busy: false });
        if (refreshAfterWrite) {
          refreshAfterWrite = false;
          void get().fetchGlobalData();
        }
      }
    }
    function requireRole(expected: User['role']) {
      const user = get().user;
      check(user && user.role === expected, 'Access denied.');
      return user;
    }
    function remote() {
      const token = get().token;
      check(token && !USE_MOCK, 'Sign in again.');
      return client(token);
    }
    async function liveTransition(
      id: string,
      status: Cleaning['status'],
      fields?: { leaderId?: string; rating?: number; comment?: string },
    ) {
      await remote().update(id, status, fields);
      refreshAfterWrite = true;
      set({
        cleanings: get().cleanings.map((c) =>
          c._id === id
            ? {
                ...c,
                status,
                ...(fields?.rating
                  ? { feedback: { rating: fields.rating, comment: fields.comment ?? '' } }
                  : {}),
                ...(status === 'Review Needed' ? { submittedAt: new Date().toISOString() } : {}),
              }
            : c,
        ),
      });
    }
    async function transition(
      id: string,
      from: Cleaning['status'],
      update: (c: Demo['cleanings'][number]) => Partial<Demo['cleanings'][number]>,
    ) {
      check(USE_MOCK, 'Batch workflow is available in local demo only.');
      const request = demo.cleanings.find((c) => c._id === id);
      check(
        request && request.status === from,
        'This request is no longer available for this action.',
      );
      const next = { ...request, ...update(request) };
      await save({ ...demo, cleanings: demo.cleanings.map((c) => (c === request ? next : c)) });
    }
    const signIn = (
      raw: string,
      password: string,
      registration?: { name: string; role: User['role']; batch?: Batch },
    ) =>
      run(async () => {
        check(!get().user, 'Sign out first.');
        const parsed = emailAddress.safeParse(raw);
        check(parsed.success, 'Enter a valid email address.');
        const email = parsed.data;
        check(password.trim().length && password.length <= 128, 'Enter a valid password.');
        if (registration && !USE_MOCK)
          check(password.trim().length >= 12, 'Use at least 12 characters.');
        if (registration) {
          check(validName(registration.name), 'Enter a valid name.');
          check(password.trim().length >= 6, 'Use at least six non-padding characters.');
          check(role.safeParse(registration.role).success, 'Invalid role.');
          check(
            USE_MOCK || ['Hosteller', 'NonHosteller'].includes(registration.role),
            'Admin registration is unavailable.',
          );
        }
        if (!USE_MOCK) {
          const data = await authenticate(email, password, registration);
          await secure.setItemAsync(liveKey, JSON.stringify(data));
          // Publish the authenticated user only when the screen can immediately fetch its data.
          set({ ...empty, ...data, busy: false, error: null });
          return;
        }
        const existing = demo.users.find((u) => u.email === email);
        if (registration) {
          if (registration.role === 'StaffLeader') {
            const team = batch.safeParse(registration.batch);
            check(team.success, 'Enter a batch name, shift and 1 to 99 workers.');
            check(
              !demo.users.some(
                (u) => u.batch?.label.toLowerCase() === team.data.label.toLowerCase(),
              ),
              'Batch name already registered. Choose another.',
            );
          }
          check(!existing, 'Email already registered.');
          check(
            await secure.isAvailableAsync(),
            'Demo registration requires Android or iOS. Use a quick demo account here.',
          );
          const user = profile.parse({ ...registration, email, id: randomUUID() });
          await secure.setItemAsync(passwordKey(user.id), password);
          try {
            await save({ ...demo, users: [...demo.users, user], active: user.id });
          } catch (e) {
            await secure.deleteItemAsync(passwordKey(user.id));
            throw e;
          }
        } else {
          const seed = MOCK_USERS.find((u) => u.email === email && u.id === existing?.id);
          check(
            existing &&
              (seed?.password ?? (await secure.getItemAsync(passwordKey(existing.id)))) ===
                password,
            'Invalid email or password.',
          );
          await save({ ...demo, active: existing.id });
        }
      });
    return {
      ...empty,
      ready: false,
      loading: false,
      busy: false,
      error: null,
      isMockMode: USE_MOCK,
      loadStoredAuth: async () => {
        if (restoring || get().busy || storageReady) return;
        restoring = true;
        try {
          if (USE_MOCK) {
            const value = await AsyncStorage.getItem(demoKey);
            demo = value === null ? initialDemo() : demoSchema.parse(JSON.parse(value));
            // Add missing seed accounts to older installations without replacing local registrations.
            for (const u of initialDemo().users) {
              if (
                u.role === 'StaffLeader' &&
                !demo.users.some((v) => v.id === u.id || v.email === u.email)
              )
                demo.users.push(u);
            }
            set({ ...visible(demo), error: null });
          } else {
            const value = await secure.getItemAsync(liveKey);
            if (value) {
              let parsed: unknown;
              try {
                parsed = JSON.parse(value);
              } catch {
                parsed = null;
              }
              const saved = session.safeParse(parsed);
              if (saved.success) {
                try {
                  const { user } = await client(saved.data.token).me();
                  set({ ...empty, user, token: saved.data.token, error: null });
                } catch (e) {
                  if (e instanceof ExpiredSession) await failed(e);
                  else {
                    set({
                      ...empty,
                      error:
                        'Could not verify your local API session. Check the connection and sign in again.',
                    });
                  }
                }
              } else await secure.deleteItemAsync(liveKey);
            }
          }
          storageReady = true;
        } catch {
          set({ ...empty, error: 'Could not restore local data. Tap to retry.' });
        } finally {
          restoring = false;
          set({ ready: true });
        }
      },
      login: (email, password) => signIn(email, password),
      register: (name, email, password, role, team) =>
        signIn(email, password, {
          name: name.trim(),
          role,
          batch: role === 'StaffLeader' ? team : undefined,
        }),
      logout: async () => {
        const result = await run(async () => {
          if (USE_MOCK) await save({ ...demo, active: null });
          else {
            let warning: string | null = null;
            try {
              await remote().logout();
            } catch (e) {
              if (!(e instanceof ExpiredSession))
                warning = 'Signed out locally. Server session could not be revoked.';
            }
            await secure.deleteItemAsync(liveKey);
            set({ ...empty, error: warning });
            return;
          }
          set({ ...empty, error: null });
        });
        if (!result.success) set({ error: 'Sign out failed. ' + result.error });
        return result;
      },
      resetDemo: () =>
        run(async () => {
          check(USE_MOCK && !get().user && !restoring, 'Reset available only on demo login.');
          const previous = demo.users;
          await save(initialDemo());
          set({ error: null });
          for (const u of previous) {
            if (!MOCK_USERS.some((seed) => seed.id === u.id))
              await secure.deleteItemAsync(passwordKey(u.id));
          }
        }, true),
      serverTask: (fn) => run(() => fn(remote())),
      loadRoster: (job) =>
        run(async () => {
          requireRole('Warden');
          if (!USE_MOCK) {
            set({ leaders: [] });
            set({ leaders: await remote().roster(job.date, job.slot) });
          }
        }),
      fetchGlobalData: async () => {
        const { user, loading, busy } = get();
        if (!user || loading || busy || USE_MOCK) return;
        const current = ++revision;
        set({ loading: true });
        try {
          const api = remote();
          // Let successful resources refresh even if another endpoint is unavailable.
          const reads: Promise<Partial<Store>>[] = [];
          if (['Hosteller', 'Warden', 'StaffLeader'].includes(user.role)) {
            reads.push(
              api.cleanings(user.role === 'StaffLeader').then((rows) => ({
                cleanings: rows.filter(
                  (c) =>
                    user.role === 'Warden' ||
                    (user.role === 'StaffLeader'
                      ? c.leaderId === user.id
                      : c.hostellerId && ownerId(c.hostellerId) === user.id),
                ),
              })),
            );
            if (user.role !== 'StaffLeader') reads.push(api.bins().then((bins) => ({ bins })));
          } else {
            reads.push(
              api.food().then((rows) => ({
                foodItems: rows.filter(
                  (f) => user.role !== 'MessAdmin' || ownerId(f.messAdminId) === user.id,
                ),
              })),
            );
            if (user.role === 'NonHosteller')
              reads.push(api.bookings().then((receipts) => ({ receipts })));
          }
          if (user.role === 'Hosteller' || user.role === 'NonHosteller') {
            reads.push(
              api
                .wallet()
                .then((wallet) => ({ wallet, user: { ...user, ecoPoints: wallet.balance } })),
            );
          }
          const results = await Promise.allSettled(reads);
          if (current !== revision) return;
          const errors = results.filter((row) => row.status === 'rejected');
          const expired = errors.find((row) => row.reason instanceof ExpiredSession);
          if (expired) throw expired.reason;
          const patch: Partial<Store> = { error: null };
          for (const row of results)
            if (row.status === 'fulfilled') Object.assign(patch, row.value);
          set(patch);
          if (errors.length) throw errors[0].reason;
        } catch (e) {
          if (revision === current) {
            if (e instanceof ExpiredSession) {
              set({ busy: true });
              await failed(e);
              set({ busy: false });
            } else set({ error: 'Refresh failed. Visible records may be stale. ' + message(e) });
          }
        } finally {
          if (revision === current) set({ loading: false });
        }
      },
      simulateBins: () =>
        run(async () => {
          check(
            USE_MOCK && ['Hosteller', 'Warden'].includes(get().user?.role ?? ''),
            'Demo simulation unavailable.',
          );
          await save({
            ...demo,
            bins: demo.bins.map((b) => {
              const capacityLevel = Math.floor(Math.random() * 101);
              return {
                ...b,
                capacityLevel,
                status:
                  capacityLevel >= 80 ? 'Critical' : capacityLevel >= 50 ? 'Warning' : 'Normal',
              };
            }),
          });
        }),
      bookCleaning: (raw, date, slot) =>
        run(async () => {
          const user = requireRole('Hosteller');
          const roomNumber = canonicalRoom(raw);
          validateCleaning(roomNumber, date, slot, !USE_MOCK);
          check(
            !(USE_MOCK ? demo.cleanings : get().cleanings).some(
              (c) =>
                canonicalRoom(c.roomNumber) === roomNumber &&
                c.date === date &&
                c.slot === slot &&
                c.status !== 'Rejected',
            ),
            'This room and slot are already booked.',
          );
          if (USE_MOCK) {
            const item: Demo['cleanings'][number] = {
              _id: randomUUID(),
              hostellerId: { _id: user.id, name: user.name },
              roomNumber,
              date,
              slot,
              status: 'Pending',
              assignedStaff: null,
              createdAt: new Date().toISOString(),
            };
            await save({ ...demo, cleanings: [item, ...demo.cleanings] });
          } else {
            const item = await remote().book(user.id, roomNumber, date, slot);
            check(ownerId(item.hostellerId) === user.id, 'Unexpected request owner.');
            set({ cleanings: [item, ...get().cleanings] });
          }
        }),
      submitCleaning: (id) =>
        run(async () => {
          const leader = requireRole('StaffLeader');
          if (!USE_MOCK) return liveTransition(id, 'Review Needed');
          await transition(id, 'Allotted', (c) => {
            check(c.leaderId === leader.id, 'Assigned leader only.');
            return { status: 'Review Needed', submittedAt: new Date().toISOString() };
          });
        }),
      giveFeedback: (id, rating, comment) =>
        run(async () => {
          const student = requireRole('Hosteller');
          if (!USE_MOCK) return liveTransition(id, 'Feedback Provided', { rating, comment });
          await transition(id, 'Review Needed', (c) => {
            check(ownerId(c.hostellerId) === student.id, 'Request owner only.');
            check(Number.isInteger(rating) && rating >= 1 && rating <= 5, 'Choose 1 to 5 stars.');
            check(comment.trim().length <= 500, 'Use at most 500 characters.');
            return { status: 'Feedback Provided', feedback: { rating, comment: comment.trim() } };
          });
        }),
      resolveCleaning: (id) =>
        run(async () => {
          requireRole('Warden');
          if (!USE_MOCK) return liveTransition(id, 'Completed');
          await transition(id, 'Feedback Provided', (c) => {
            check(c.feedback, 'Student feedback required.');
            return { status: 'Completed' };
          });
        }),
      updateCleaningStatus: (id, status, staff) =>
        run(async () => {
          requireRole('Warden');
          if (!USE_MOCK) return liveTransition(id, status, { leaderId: staff });
          if (status === 'Allotted') {
            const leader = demo.users.find((u) => u.role === 'StaffLeader' && u.id === staff);
            check(leader?.batch, 'Select a registered leader.');
            const current = demo.cleanings.find((c) => c._id === id);
            const legacy = current?.status === 'Allotted' && !current.leaderId;
            return transition(id, legacy ? 'Allotted' : 'Pending', (c) => {
              check(
                !busyInSlot(demo.cleanings, leader.id, c),
                'Batch already assigned for this slot.',
              );
              return { status, leaderId: leader.id, assignedStaff: leader.name + ' (Lead)' };
            });
          }
          check(
            get().cleanings.some((c) => c._id === id && c.status === 'Pending'),
            'Request is no longer pending.',
          );
          check(status === 'Rejected', 'Invalid action.');
          await transition(id, 'Pending', () => ({ status }));
        }),
      postFoodItem: (label, details, price, pickup, editing) =>
        run(async () => {
          const user = requireRole('MessAdmin');
          const title = label.trim(),
            description = details.trim();
          check(
            title.length >= 2 && title.length <= 100 && /[\p{L}\d]/u.test(title),
            'Enter a title of 2 to 100 characters.',
          );
          check(
            description.length >= 10 && description.length <= 1000,
            'Enter a description of 10 to 1000 characters.',
          );
          check(
            Number.isFinite(price) &&
              price >= 0 &&
              price < 1e7 &&
              Number(price.toFixed(2)) === price,
            'Enter a valid price.',
          );
          if (USE_MOCK) {
            const item: FoodItem = {
              _id: randomUUID(),
              messAdminId: { _id: user.id, name: user.name },
              title,
              description,
              price,
              status: 'Available',
              createdAt: new Date().toISOString(),
            };
            await save({ ...demo, foodItems: [item, ...demo.foodItems] });
          } else {
            check(pickup, 'Pickup details required.');
            const item = await remote().post(
              title,
              description,
              price,
              pickup,
              editing && editing.revision !== undefined
                ? { id: editing._id, revision: editing.revision }
                : undefined,
            );
            check(ownerId(item.messAdminId) === user.id, 'Unexpected listing owner.');
            set({ foodItems: [item, ...get().foodItems.filter((f) => f._id !== item._id)] });
          }
        }),
      deleteFoodItem: (id) =>
        run(async () => {
          requireRole('MessAdmin');
          check(
            get().foodItems.some((f) => f._id === id),
            'Listing unavailable.',
          );
          if (USE_MOCK)
            await save({ ...demo, foodItems: demo.foodItems.filter((f) => f._id !== id) });
          else {
            await remote().remove(id);
            set({ foodItems: get().foodItems.filter((f) => f._id !== id) });
          }
        }),
      reserveFood: (item, quantity = 1) =>
        run(async () => {
          const user = requireRole('NonHosteller');
          if (!USE_MOCK) {
            check(
              item.revision !== undefined &&
                Number.isInteger(quantity) &&
                quantity > 0 &&
                quantity <= (item.remaining ?? 0),
              'Choose an available quantity.',
            );
            const receipt = await remote().reserve(item._id, quantity, item.revision);
            set({
              receipts: [receipt, ...get().receipts],
              foodItems: get().foodItems.filter((f) => f._id !== item._id),
            });
            return receipt.token;
          }
          const available = demo.foodItems.find(
            (f) => f._id === item._id && f.status === 'Available',
          );
          check(available, 'This listing is no longer available.');
          const token = 'DEMO-' + randomUUID().slice(0, 8).toUpperCase();
          await save({
            ...demo,
            foodItems: demo.foodItems.map((f) =>
              f === available ? { ...f, status: 'SoldOut' } : f,
            ),
            bookings: [...demo.bookings, { ...available, userId: user.id, token }],
          });
          return token;
        }),
    };
  });
}
export const useStore = createAppStore();
