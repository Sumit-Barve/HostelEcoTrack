import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { allow } from './permissions.js';

const id = z.string().regex(/^[a-f0-9]{24}$/);
const registration = z.strictObject({
  location: z
    .string()
    .trim()
    .overwrite((v) => v.replace(/ +/g, ' '))
    .min(2)
    .max(100)
    .regex(/[\p{L}\d]/u),
});
const revision = z.number().int().nonnegative();
const update = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('simulate'),
    revision,
    capacityLevel: z.number().int().min(0).max(100),
  }),
  z.strictObject({ action: z.literal('empty'), revision }),
]);
const event = new mongoose.Schema(
  {
    action: { type: String, enum: ['register', 'simulate', 'empty'], required: true },
    at: { type: Date, required: true },
    capacityLevel: { type: Number, required: true },
    revision: { type: Number, required: true },
    actor: { type: String, required: true },
    alertChange: { type: String, enum: ['opened', 'cleared'] },
  },
  { _id: false },
);
const schema = new mongoose.Schema(
  {
    location: { type: String, required: true },
    locationKey: { type: String, required: true, unique: true, select: false },
    capacityLevel: { type: Number, required: true, min: 0, max: 100 },
    revision: { type: Number, required: true },
    observedAt: { type: Date, required: true },
    lastEmptied: { type: Date, required: true },
    criticalSince: { type: Date, default: null },
    events: { type: [event], select: false, default: [] },
  },
  { versionKey: false },
);
export const Bin = mongoose.model('SimulatedBin', schema);
const critical = 80;
function view(b: InstanceType<typeof Bin>) {
  return {
    _id: b.id,
    source: 'simulated',
    location: b.location,
    capacityLevel: b.capacityLevel,
    status: b.capacityLevel >= critical ? 'Critical' : b.capacityLevel >= 50 ? 'Warning' : 'Normal',
    revision: b.revision,
    observedAt: b.observedAt,
    lastEmptied: b.lastEmptied,
    criticalSince: b.criticalSince,
  };
}
export function binRoutes(now: () => number) {
  const router = Router();
  const warden = allow('Warden');
  router.get('/bins', allow('Hosteller', 'Warden'), async (_req, res) => {
    const bins = await Bin.find().sort({ capacityLevel: -1, location: 1 });
    res.json(bins.map(view));
  });
  router.get('/bins/alerts', warden, async (_req, res) => {
    const bins = await Bin.find({ capacityLevel: { $gte: critical } }).sort({ criticalSince: 1 });
    res.json(bins.map(view));
  });
  router.get('/bins/:id/history', warden, async (req, res) => {
    const bin = await Bin.findById(id.parse(req.params.id)).select('+events');
    if (!bin) {
      res.status(404).json({ error: 'Bin not found.' });
      return;
    }
    res.json({ source: 'simulated', location: bin.location, events: [...bin.events].reverse() });
  });
  router.post('/bins', warden, async (req, res) => {
    const { location } = registration.parse(req.body);
    const at = new Date(now());
    const bin = await Bin.create({
      location,
      locationKey: location.toLowerCase(),
      capacityLevel: 0,
      revision: 0,
      observedAt: at,
      lastEmptied: at,
      events: [
        { actor: res.locals.account.id, action: 'register', capacityLevel: 0, revision: 0, at },
      ],
    });
    res.status(201).json(view(bin));
  });
  router.patch('/bins/:id', warden, async (req, res) => {
    const input = update.parse(req.body);
    const filter = { _id: id.parse(req.params.id), revision: input.revision };
    const previous = await Bin.findOne(filter);
    const conflict = { error: 'Bin missing or changed. Refresh and try again.' };
    if (!previous) {
      res.status(409).json(conflict);
      return;
    }
    const at = new Date(now());
    const level = input.action === 'empty' ? 0 : input.capacityLevel;
    const active = level >= critical;
    const wasActive = previous.capacityLevel >= critical;
    const alertChange = wasActive === active ? undefined : active ? 'opened' : 'cleared';
    const row = {
      actor: res.locals.account.id,
      action: input.action,
      capacityLevel: level,
      revision: input.revision + 1,
      at,
      alertChange,
    };
    // The same revision guards both the snapshot and its bounded event history.
    const bin = await Bin.findOneAndUpdate(
      filter,
      {
        $set: {
          observedAt: at,
          capacityLevel: level,
          criticalSince: active ? (previous.criticalSince ?? at) : null,
          ...(input.action === 'empty' ? { lastEmptied: at } : {}),
        },
        $inc: { revision: 1 },
        $push: { events: { $each: [row], $slice: -100 } },
      },
      { returnDocument: 'after' },
    );
    if (!bin) {
      res.status(409).json(conflict);
      return;
    }
    res.json(view(bin));
  });
  return router;
}
