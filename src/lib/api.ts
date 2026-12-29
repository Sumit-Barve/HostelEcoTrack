import { z } from 'zod';
import {
  session,
  bin,
  cleaning,
  food,
  check,
  User,
  profile,
  leader,
  wallet,
  receipt,
  Pickup,
  Batch,
  Cleaning,
} from './models';

// Only an explicit Android emulator development session can use the loopback proxy.
const selected =
  typeof __DEV__ !== 'undefined' &&
  __DEV__ &&
  process.env.EXPO_PUBLIC_WASTESMART_MODE === 'emulator';
const isolated =
  selected &&
  require('react-native').Platform.OS === 'android' &&
  require('expo-device').isDevice === false;
export const API_BASE_URL: string = isolated ? 'http://127.0.0.1:4185' : '';
export const USE_MOCK = !isolated;
export class ExpiredSession extends Error {}

async function request<T>(
  method: string,
  path: string,
  schema: z.ZodType<T>,
  token: string,
  body?: object,
): Promise<T> {
  check(
    !USE_MOCK &&
      (API_BASE_URL.startsWith('https://') ||
        (isolated && API_BASE_URL === 'http://127.0.0.1:4185')),
    'No secure development server configured.',
  );
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const res = await fetch(API_BASE_URL + path, {
      method,
      headers,
      signal: controller.signal,
      body: body && JSON.stringify(body),
    });
    if (res.status === 401 && token)
      throw new ExpiredSession('Session expired. Please sign in again.');
    if (res.status === 409) {
      if (path === '/api/cleanings')
        throw Error(
          'Check the scheduled time and current assignment. Refresh the request before retrying.',
        );
      if (path === '/api/reservations/redeem')
        throw Error('Check the pickup time, listing owner and whether this code was already used.');
      if (path === '/api/auth/register') throw Error('Email already registered.');
      throw Error('Record changed, unavailable or already used. Refresh and try again.');
    }
    if (res.status === 400) throw Error('Check the details and try again.');
    check(
      res.ok,
      res.status === 401
        ? 'Invalid credentials.'
        : res.status === 403
          ? 'Access denied.'
          : 'Server request failed (' + res.status + '). Try again.',
    );
    const raw = await res.text();
    const data: unknown = raw.trim() ? JSON.parse(raw) : res.status === 204 ? undefined : null;
    const result = schema.safeParse(data);
    check(result.success, 'Unexpected server data. Please retry.');
    return result.data;
  } catch (error) {
    if (controller.signal.aborted)
      throw new Error('Request timed out. Check your connection and retry.');
    if (error instanceof SyntaxError) throw new Error('Invalid server response. Please retry.');
    if (error instanceof TypeError)
      throw new Error('Network unavailable. Check your connection and retry.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
const authResponse = z
  .object({ token: z.string(), user: z.looseObject({}) })
  .transform(({ token, user }) => ({ token, user: { ...user, id: user.id ?? user._id } }))
  .pipe(session);
const ack = z.union([z.undefined(), z.strictObject({ success: z.literal(true) })]);
export function authenticate(
  email: string,
  password: string,
  registration?: { name: string; role: User['role'] },
) {
  return request(
    'POST',
    registration ? '/api/auth/register' : '/api/auth/login',
    authResponse,
    '',
    {
      email,
      password,
      ...registration,
    },
  );
}
export function client(token: string) {
  return {
    me: () => request('GET', '/api/auth/me', z.object({ user: profile }), token),
    logout: () => request('POST', '/api/auth/logout', ack, token, {}),
    wallet: (page = 1) => request('GET', '/api/eco-points?page=' + page, wallet, token),
    roster: (date: string, slot: string) =>
      request(
        'GET',
        '/api/staff-leaders?date=' + encodeURIComponent(date) + '&slot=' + encodeURIComponent(slot),
        leader.array(),
        token,
      ),
    registerLeader: (name: string, email: string, password: string, batch: Batch) =>
      request('POST', '/api/staff-leaders', leader, token, {
        name,
        email,
        password,
        batch,
        role: 'StaffLeader',
      }),
    addBin: (location: string) => request('POST', '/api/bins', bin, token, { location }),
    readBin: (id: string, revision: number, capacityLevel?: number) =>
      request('PATCH', '/api/bins/' + id, bin, token, {
        revision,
        action: capacityLevel === undefined ? 'empty' : 'simulate',
        capacityLevel,
      }),
    history: (id: string) =>
      request(
        'GET',
        '/api/bins/' + id + '/history',
        z.object({
          source: z.literal('simulated'),
          events: z.array(
            z.object({
              action: z.string(),
              revision: z.number(),
              capacityLevel: z.number(),
              at: z.string(),
              alertChange: z.string().optional(),
            }),
          ),
        }),
        token,
      ),
    bookings: () => request('GET', '/api/reservations', receipt.array(), token),
    reserve: (listingId: string, quantity: number, revision: number) =>
      request('POST', '/api/reservations', receipt, token, { listingId, quantity, revision }),
    redeem: (code: string) =>
      request(
        'POST',
        '/api/reservations/redeem',
        z.object({ success: z.literal(true), title: z.string(), quantity: z.number() }),
        token,
        { token: code },
      ),
    bins: () => request('GET', '/api/bins', bin.array(), token),
    cleanings: (staff = false): Promise<Cleaning[]> =>
      request(
        'GET',
        '/api/cleanings',
        staff ? cleaning.omit({ hostellerId: true }).array() : cleaning.array(),
        token,
      ),
    food: () => request('GET', '/api/food', food.array(), token),
    book: (hostellerId: string, roomNumber: string, date: string, slot: string) =>
      request('POST', '/api/cleanings', cleaning, token, { hostellerId, roomNumber, date, slot }),
    update: (
      id: string,
      status: string,
      fields: { leaderId?: string; rating?: number; comment?: string } = {},
    ) => request('PATCH', '/api/cleanings', ack, token, { id, status, ...fields }),
    post: (
      title: string,
      description: string,
      price: number,
      pickup: Pickup,
      edit?: { id: string; revision: number },
    ) =>
      request(edit ? 'PATCH' : 'POST', '/api/food' + (edit ? '/' + edit.id : ''), food, token, {
        title,
        description,
        price,
        ...pickup,
        revision: edit?.revision,
      }),
    remove: (id: string) => request('DELETE', '/api/food?id=' + encodeURIComponent(id), ack, token),
  };
}
