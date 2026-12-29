import { Router } from 'express';
import mongoose from 'mongoose';
import { createHmac, createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { allow } from './permissions.js';
import { getPickupKey } from './database.js';

const id = z.string().regex(/^[a-f0-9]{24}$/);
const quantity = z.number().int().min(1).max(1000);
const revision = z.number().int().nonnegative();
const timestamp = z.iso
  .datetime({ offset: true })
  .transform((v) => new Date(v))
  .pipe(z.date());
const fields = z.strictObject({
  title: z
    .string()
    .trim()
    .min(2)
    .max(100)
    .regex(/[\p{L}\d]/u),
  description: z.string().trim().min(10).max(1000),
  price: z
    .number()
    .min(0)
    .max(9999999.99)
    .refine((n) => Number(n.toFixed(2)) === n),
  quantity,
  pickupLocation: z.string().trim().min(2).max(120),
  pickupStart: timestamp,
  pickupEnd: timestamp,
  expiresAt: timestamp,
});
const create = fields.extend({ messAdminId: id.optional() });
const edit = fields
  .partial()
  .extend({ revision })
  .refine((v) => Object.keys(v).length > 1);
const reserve = z.strictObject({ listingId: id, quantity, revision });
const redeem = z.strictObject({ token: z.string().regex(/^WS1\.[A-Za-z0-9_-]{43}$/) });
const booking = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true },
    quantity: { type: Number, required: true },
    bookedAt: { type: Date, required: true },
    digest: { type: String, required: true },
    redeemedAt: Date,
    credit: Number,
  },
  { versionKey: false },
);
const schema = new mongoose.Schema(
  {
    messAdminId: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true },
    remaining: { type: Number, required: true },
    pickupLocation: { type: String, required: true },
    pickupStart: { type: Date, required: true },
    pickupEnd: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    revision: { type: Number, default: 0 },
    archived: { type: Boolean, default: false },
    bookings: { type: [booking], default: [], select: false },
  },
  { timestamps: true, versionKey: false },
);
schema.index({ 'bookings.userId': 1 });
schema.index({ 'bookings.digest': 1 });
schema.index({ messAdminId: 1, archived: 1 });
export const Food = mongoose.model('Food', schema);
type Listing = InstanceType<typeof Food>;
type Reservation = mongoose.InferSchemaType<typeof booking>;

function pickupCode(bookingId: string) {
  return 'WS1.' + createHmac('sha256', getPickupKey()).update(bookingId).digest('base64url');
}
function digest(code: string) {
  return createHash('sha256').update(code).digest('hex');
}
function validWindow(item: Pick<Listing, 'pickupStart' | 'pickupEnd' | 'expiresAt'>, time: Date) {
  return (
    item.pickupStart < item.pickupEnd && item.expiresAt > time && item.expiresAt <= item.pickupEnd
  );
}
function details(f: Listing) {
  return {
    title: f.title,
    description: f.description,
    price: f.price,
    pickupLocation: f.pickupLocation,
    pickupStart: f.pickupStart,
    pickupEnd: f.pickupEnd,
    expiresAt: f.expiresAt,
  };
}
function listing(f: Listing, time: Date) {
  return {
    ...details(f),
    _id: f.id,
    messAdminId: f.messAdminId,
    createdAt: f.createdAt,
    quantity: f.quantity,
    remaining: f.remaining,
    revision: f.revision,
    status: f.expiresAt <= time ? 'Expired' : f.remaining === 0 ? 'SoldOut' : 'Available',
  };
}
function receipt(f: Listing, b: Reservation, time: Date) {
  const status = b.redeemedAt ? 'Redeemed' : time >= f.pickupEnd ? 'Expired' : 'Reserved';
  return {
    ...details(f),
    _id: b._id,
    listingId: f.id,
    quantity: b.quantity,
    totalPaise: Math.round(f.price * 100) * b.quantity,
    bookedAt: b.bookedAt,
    redeemedAt: b.redeemedAt,
    status,
    token: status === 'Reserved' ? pickupCode(b._id) : undefined,
  };
}
const conflict = { error: 'Listing unavailable or changed. Refresh and try again.' };
export function foodRoutes(now: () => number) {
  const router = Router();
  const admin = allow('MessAdmin'),
    student = allow('NonHosteller');
  router.get('/food', allow('MessAdmin', 'NonHosteller'), async (_req, res) => {
    const user = res.locals.account;
    const time = new Date(now());
    const filter =
      user.role === 'MessAdmin'
        ? { messAdminId: user.id }
        : { remaining: { $gt: 0 }, expiresAt: { $gt: time } };
    const items = await Food.find({ ...filter, archived: false }).sort({ createdAt: -1 });
    res.json(items.map((item) => listing(item, time)));
  });
  router.post('/food', admin, async (req, res) => {
    const { messAdminId, ...input } = create.parse(req.body);
    const owner = res.locals.account.id;
    if (messAdminId && messAdminId !== owner) {
      res.status(403).json({ error: 'Invalid owner.' });
      return;
    }
    const time = new Date(now());
    if (!validWindow(input, time)) {
      res.status(400).json({ error: 'Invalid pickup or expiration time.' });
      return;
    }
    const item = await Food.create({ ...input, messAdminId: owner, remaining: input.quantity });
    res.status(201).json(listing(item, time));
  });
  router.patch('/food/:id', admin, async (req, res) => {
    const { revision, ...changes } = edit.parse(req.body);
    const time = new Date(now());
    const filter = {
      _id: id.parse(req.params.id),
      messAdminId: res.locals.account.id,
      archived: false,
      revision,
      'bookings.0': { $exists: false },
      expiresAt: { $gt: time },
    };
    const old = await Food.findOne(filter);
    if (!old) {
      res.status(409).json(conflict);
      return;
    }
    if (!validWindow({ ...details(old), ...changes }, time)) {
      res.status(400).json({ error: 'Invalid pickup or expiration time.' });
      return;
    }
    const item = await Food.findOneAndUpdate(
      filter,
      { $set: { ...changes, remaining: changes.quantity ?? old.quantity }, $inc: { revision: 1 } },
      { returnDocument: 'after' },
    );
    if (!item) {
      res.status(409).json(conflict);
      return;
    }
    res.json(listing(item, time));
  });
  router.delete('/food', admin, async (req, res) => {
    // Keep history intact, and never remove a promised meal before collection.
    const result = await Food.updateOne(
      {
        _id: id.parse(req.query.id),
        messAdminId: res.locals.account.id,
        archived: false,
        $or: [
          { pickupEnd: { $lte: new Date(now()) } },
          { bookings: { $not: { $elemMatch: { redeemedAt: { $exists: false } } } } },
        ],
      },
      { $set: { archived: true } },
    );
    if (!result.modifiedCount) {
      res.status(409).json(conflict);
      return;
    }
    res.sendStatus(204);
  });
  router.post('/reservations', student, async (req, res) => {
    const { listingId, quantity, revision } = reserve.parse(req.body);
    const userId = res.locals.account.id;
    const time = new Date(now());
    const bookingId = randomUUID();
    const row = {
      _id: bookingId,
      userId,
      quantity,
      bookedAt: time,
      digest: digest(pickupCode(bookingId)),
    };
    // Bounded by 1000 servings. Stock and booking change together in one document.
    const item = await Food.findOneAndUpdate(
      {
        _id: listingId,
        archived: false,
        revision,
        remaining: { $gte: quantity },
        expiresAt: { $gt: time },
        'bookings.userId': { $ne: userId },
      },
      { $inc: { remaining: -quantity }, $push: { bookings: row } },
      { returnDocument: 'after' },
    );
    if (!item) {
      res.status(409).json(conflict);
      return;
    }
    res.status(201).json(receipt(item, row, time));
  });
  router.get('/reservations', student, async (_req, res) => {
    const userId = res.locals.account.id;
    const time = new Date(now());
    const items = await Food.find({ 'bookings.userId': userId }).select('+bookings');
    const rows = items.flatMap((f) =>
      f.bookings.filter((b) => b.userId === userId).map((b) => receipt(f, b, time)),
    );
    res.json(rows.sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime()));
  });
  router.post('/reservations/redeem', admin, async (req, res) => {
    const hash = digest(redeem.parse(req.body).token);
    const time = new Date(now());
    const item = await Food.findOneAndUpdate(
      {
        messAdminId: res.locals.account.id,
        archived: false,
        pickupStart: { $lte: time },
        pickupEnd: { $gt: time },
        bookings: { $elemMatch: { digest: hash, redeemedAt: { $exists: false } } },
      },
      { $set: { 'bookings.$.redeemedAt': time, 'bookings.$.credit': 1 } },
      { returnDocument: 'after' },
    ).select('+bookings');
    const row = item?.bookings.find((b) => b.digest === hash);
    if (!item || !row) {
      res.status(409).json({ error: 'Code unavailable for this pickup.' });
      return;
    }
    res.json({
      success: true,
      listingId: item.id,
      title: item.title,
      quantity: row.quantity,
      redeemedAt: row.redeemedAt,
    });
  });
  return router;
}
