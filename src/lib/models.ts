import { z } from 'zod';

const text = z.string().trim().min(1);
const id = text.regex(/^[a-zA-Z0-9_-]+$/);
export const role = z.enum(['Hosteller', 'Warden', 'MessAdmin', 'NonHosteller', 'StaffLeader']);
export const batch = z.object({
  label: text
    .min(2)
    .max(36)
    .regex(/^[\p{L}\p{N} .'-]+$/u),
  shift: z.enum(['Morning', 'Afternoon', 'Evening']),
  workers: z.number().int().min(1).max(99),
});
export type Batch = z.infer<typeof batch>;
export const emailAddress = z.string().trim().toLowerCase().pipe(z.email());
export const profile = z.object({
  id,
  name: text,
  email: emailAddress,
  role,
  batch: batch.optional(),
  ecoPoints: z.number().nonnegative().default(0),
});
export const session = z.object({
  user: profile,
  token: text,
});
const owner = z.union([id, z.object({ _id: id, name: text })]);
export const ownerId = (value: z.infer<typeof owner>) =>
  typeof value === 'string' ? value : value._id;

export const bin = z.object({
  _id: id,
  location: text,
  capacityLevel: z.number().min(0).max(100),
  status: z.enum(['Normal', 'Warning', 'Critical']),
  lastEmptied: text,
  source: z.literal('simulated').optional(),
  revision: z.number().int().optional(),
  observedAt: z.iso.datetime().optional(),
  criticalSince: text.nullable().optional(),
});
export const cleaning = z.object({
  _id: id,
  hostellerId: owner,
  roomNumber: text,
  date: text,
  slot: text,
  status: z.enum([
    'Pending',
    'Allotted',
    'Completed',
    'Rejected',
    'Review Needed',
    'Feedback Provided',
  ]),
  leaderId: id.optional(),
  submittedAt: z.iso.datetime().optional(),
  feedback: z
    .object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500) })
    .optional(),
  assignedStaff: text.nullable().default(null),
  createdAt: text,
});
export const food = z.object({
  _id: id,
  messAdminId: owner,
  title: text,
  description: text,
  price: z.number().nonnegative(),
  status: z.enum(['Available', 'SoldOut', 'Expired']),
  revision: z.number().int().optional(),
  quantity: z.number().int().optional(),
  remaining: z.number().int().optional(),
  pickupLocation: text.optional(),
  pickupStart: z.iso.datetime().optional(),
  pickupEnd: z.iso.datetime().optional(),
  expiresAt: z.iso.datetime().optional(),
  createdAt: text,
});
export const booking = food
  .pick({ _id: true, title: true, price: true })
  .extend({ userId: id, token: text });
export const receipt = z
  .object({
    _id: id,
    listingId: id,
    title: text,
    price: z.number().nonnegative(),
    quantity: z.number().int().positive(),
    totalPaise: z.number().int().nonnegative(),
    pickupLocation: text,
    pickupStart: z.iso.datetime(),
    pickupEnd: z.iso.datetime(),
    status: z.enum(['Reserved', 'Redeemed', 'Expired']),
    token: text.optional(),
  })
  .refine((b) => b.status !== 'Reserved' || !!b.token);
export const wallet = z.object({
  balance: z.number().nonnegative(),
  count: z.number().int(),
  entries: z.array(
    z.object({
      reference: text,
      at: text,
      activity: text,
      points: z.number().int(),
    }),
  ),
});
export const leader = z.object({
  id,
  name: text,
  batch,
  available: z.boolean().optional(),
  shiftMatch: z.boolean().optional(),
});
export type Leader = z.infer<typeof leader>;
export type Wallet = z.infer<typeof wallet>;
export type Pickup = {
  quantity: number;
  pickupLocation: string;
  pickupStart: string;
  pickupEnd: string;
  expiresAt: string;
};
export type Receipt = z.infer<typeof receipt>;
export const demoSchema = z.object({
  users: z.array(profile),
  bins: z.array(bin),
  cleanings: z.array(cleaning),
  foodItems: z.array(food),
  bookings: z.array(booking),
  active: id.nullable(),
});
export type User = z.infer<typeof profile>;
export type Bin = z.infer<typeof bin>;
export type Cleaning = Omit<z.infer<typeof cleaning>, 'hostellerId'> & {
  hostellerId?: z.infer<typeof owner>;
};
export type FoodItem = z.infer<typeof food>;
export type Booking = z.infer<typeof booking>;
export type Demo = z.infer<typeof demoSchema>;

export const slots = ['Morning (9AM - 12PM)', 'Afternoon (1PM - 4PM)', 'Evening (5PM - 8PM)'];
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export function validName(name: string) {
  return name.length >= 2 && name.length <= 70 && /^[\p{L}][\p{L}\p{M} .'-]*$/u.test(name);
}
export function slotStart(date: string, slot: string, campus: boolean) {
  const hour = ['09', '13', '17'][slots.indexOf(slot)];
  return Date.parse(date + 'T' + hour + ':00:00' + (campus ? '+05:30' : ''));
}
export function validateCleaning(room: string, date: string, slot: string, campus = false) {
  check(
    /^[a-zA-Z0-9][a-zA-Z0-9 -]{0,14}$/.test(room) && /\d/.test(room),
    'Enter a room number such as A-204.',
  );
  const [year, month, day] = date.split('-').map(Number);
  const start = new Date(year, month - 1, day, [9, 13, 17][slots.indexOf(slot)]);
  check(
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      start.getFullYear() === year &&
      start.getMonth() === month - 1 &&
      start.getDate() === day,
    'Enter a valid calendar date (YYYY-MM-DD).',
  );
  const scheduled = slotStart(date, slot, campus);
  check(slots.includes(slot) && scheduled > Date.now(), 'Choose a future cleaning slot.');
}
export function parsePrice(value: string) {
  return /^\d{1,7}(\.\d{1,2})?$/.test(value.trim()) ? Number(value) : NaN;
}

export function busyInSlot(items: Cleaning[], leaderId: string, request: Cleaning) {
  return items.some(
    (c) =>
      c.status === 'Allotted' &&
      c.leaderId === leaderId &&
      c.date === request.date &&
      c.slot === request.slot,
  );
}
