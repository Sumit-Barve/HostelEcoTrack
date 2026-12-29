import { allow } from './permissions.js';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { User, createAccount, staff, type Role, type Account } from './accounts.js';

const slots = ['Morning (9AM - 12PM)', 'Afternoon (1PM - 4PM)', 'Evening (5PM - 8PM)'] as const;
const schedule = z.strictObject({ date: z.iso.date(), slot: z.enum(slots) });
const id = z.string().regex(/^[a-f0-9]{24}$/);
const booking = schedule.extend({
  hostellerId: id.optional(),
  roomNumber: z
    .string()
    .trim()
    .overwrite((s) => s.replace(/ +/g, ' '))
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9 -]{0,14}$/)
    .regex(/\d/),
});
const update = z.discriminatedUnion('status', [
  z.strictObject({ id, status: z.literal('Rejected') }),
  z.strictObject({ id, status: z.literal('Allotted'), leaderId: id }),
  z.strictObject({ id, status: z.literal('Review Needed') }),
  z.strictObject({
    id,
    status: z.literal('Feedback Provided'),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(500).default(''),
  }),
  z.strictObject({ id, status: z.literal('Completed') }),
]);
const schema = new mongoose.Schema(
  {
    hostellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    roomNumber: { type: String, required: true },
    date: { type: String, required: true },
    slot: { type: String, enum: slots, required: true },
    startsAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Rejected', 'Allotted', 'Review Needed', 'Feedback Provided', 'Completed'],
      default: 'Pending',
    },
    reserved: { type: Boolean, default: true },
    leaderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    assignedStaff: String,
    dispatchedBy: mongoose.Schema.Types.ObjectId,
    dispatchedAt: Date,
    rejectedBy: mongoose.Schema.Types.ObjectId,
    rejectedAt: Date,
    submittedAt: Date,
    feedback: { type: new mongoose.Schema({ rating: Number, comment: String }, { _id: false }) },
    reviewedAt: Date,
    resolvedBy: mongoose.Schema.Types.ObjectId,
    resolvedAt: Date,
    credit: Number,
  },
  { timestamps: true, versionKey: false },
);
schema.index({ hostellerId: 1, status: 1 });
// Rejection frees the room. Submitting early within a slot never frees the batch.
schema.index(
  { roomNumber: 1, date: 1, slot: 1 },
  { unique: true, partialFilterExpression: { reserved: true } },
);
schema.index(
  { leaderId: 1, date: 1, slot: 1 },
  { unique: true, partialFilterExpression: { leaderId: { $exists: true } } },
);
export const Cleaning = mongoose.model('Cleaning', schema);

export function cleaningRoutes(now: () => number) {
  const router = Router();
  router.post('/staff-leaders', allow('Warden'), async (req, res) => {
    const user = await createAccount(staff.parse(req.body));
    res.status(201).json({ id: user.id, name: user.name, batch: user.batch });
  });
  router.get('/staff-leaders', allow('Warden'), async (req, res) => {
    const query = schedule.parse(req.query);
    const assigned = await Cleaning.distinct('leaderId', query);
    const busy = new Set(assigned.map(String));
    const leaders = await User.find({ role: 'StaffLeader' }).select('name batch').sort({ name: 1 });
    res.json(
      leaders.map((u) => ({
        id: u.id,
        name: u.name,
        batch: u.batch,
        available: !busy.has(u.id),
        shiftMatch: !!u.batch && query.slot.startsWith(u.batch.shift),
      })),
    );
  });
  router.get('/cleanings', allow('Hosteller', 'Warden', 'StaffLeader'), async (_req, res) => {
    const user: Account = res.locals.account;
    const filter =
      user.role === 'Warden'
        ? {}
        : user.role === 'Hosteller'
          ? { hostellerId: user._id }
          : { leaderId: user._id };
    const query = Cleaning.find(filter)
      .select('-reserved -dispatchedBy -rejectedBy -resolvedBy')
      .sort({ createdAt: -1 });
    if (user.role === 'Warden') query.populate('hostellerId', 'name');
    if (user.role === 'StaffLeader') query.select('-feedback -hostellerId');
    res.json(await query.lean());
  });
  router.post('/cleanings', allow('Hosteller'), async (req, res) => {
    const user: Account = res.locals.account;
    const { hostellerId, ...input } = booking.parse(req.body);
    if (hostellerId && hostellerId !== user.id) {
      res.status(403).json({ error: 'Invalid owner.' });
      return;
    }
    // VESIT schedule uses Indian Standard Time regardless of the API host's timezone.
    const hour = ['09', '13', '17'][slots.indexOf(input.slot)];
    const startsAt = new Date(input.date + 'T' + hour + ':00:00+05:30');
    if (startsAt.getTime() <= now()) {
      res.status(400).json({ error: 'Choose a future slot.' });
      return;
    }
    const item = await Cleaning.create({ ...input, hostellerId: user._id, startsAt });
    res.status(201).json(item);
  });
  router.patch('/cleanings', allow('Hosteller', 'Warden', 'StaffLeader'), async (req, res) => {
    const user: Account = res.locals.account;
    const input = update.parse(req.body);
    const time = new Date(now());
    const base = { _id: input.id };
    const required: Role =
      input.status === 'Review Needed'
        ? 'StaffLeader'
        : input.status === 'Feedback Provided'
          ? 'Hosteller'
          : 'Warden';
    if (user.role !== required) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    // Match the expected state and owner in the same write. A stale or repeated action cannot win.
    let result;
    switch (input.status) {
      case 'Allotted': {
        const leader = await User.findOne({ _id: input.leaderId, role: 'StaffLeader' });
        if (!leader?.batch) {
          res.status(400).json({ error: 'Unknown leader.' });
          return;
        }
        result = await Cleaning.updateOne(
          { ...base, status: 'Pending', startsAt: { $gt: time } },
          {
            $set: {
              status: input.status,
              leaderId: leader._id,
              assignedStaff: leader.name + ' (Lead)',
              dispatchedAt: time,
              dispatchedBy: user._id,
            },
          },
        );
        break;
      }
      case 'Rejected':
        result = await Cleaning.updateOne(
          { ...base, status: 'Pending' },
          {
            $set: { status: input.status, reserved: false, rejectedBy: user._id, rejectedAt: time },
          },
        );
        break;
      case 'Review Needed':
        result = await Cleaning.updateOne(
          { ...base, status: 'Allotted', leaderId: user._id, startsAt: { $lte: time } },
          { $set: { status: input.status, submittedAt: time } },
        );
        break;
      case 'Feedback Provided':
        result = await Cleaning.updateOne(
          { ...base, status: 'Review Needed', hostellerId: user._id },
          {
            $set: {
              status: input.status,
              feedback: { rating: input.rating, comment: input.comment },
              reviewedAt: time,
            },
          },
        );
        break;
      case 'Completed':
        result = await Cleaning.updateOne(
          { ...base, status: 'Feedback Provided' },
          { $set: { status: input.status, resolvedBy: user._id, resolvedAt: time, credit: 1 } },
        );
        break;
    }
    if (!result.modifiedCount) {
      res
        .status(409)
        .json({ error: 'Request unavailable for this action. Refresh and check the schedule.' });
      return;
    }
    res.json({ success: true });
  });
  return router;
}
