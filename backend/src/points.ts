import { Router } from 'express';
import { z } from 'zod';
import type { PipelineStage } from 'mongoose';
import type { Account } from './accounts.js';
import { Cleaning } from './cleaning.js';
import { Food } from './food.js';
import { allow } from './permissions.js';

type Credit = {
  reference: string;
  activity: 'Cleaning feedback verified' | 'Food collected';
  at: Date;
  points: number;
};
type Page = { total: { points: number; count: number }[]; entries: Credit[] };

// Each award is stored on its source event in the same atomic write.
// The profile field is an opening balance, never an independently incremented counter.
export async function wallet(user: Account, page?: number) {
  const openingBalance = user.ecoPoints;
  const totals: PipelineStage.FacetPipelineStage[] = [
    { $group: { _id: null, points: { $sum: '$points' }, count: { $sum: 1 } } },
  ];
  const entries: PipelineStage.FacetPipelineStage[] = [
    { $sort: { at: -1, reference: 1 } },
    { $skip: ((page ?? 1) - 1) * 25 },
    { $limit: 25 },
  ];
  const facet = { $facet: { total: totals, ...(page ? { entries } : {}) } };
  let data: Page | undefined;
  if (user.role === 'Hosteller') {
    [data] = await Cleaning.aggregate<Page>([
      { $match: { hostellerId: user._id, status: 'Completed', credit: { $gt: 0 } } },
      {
        $project: {
          _id: 0,
          reference: { $toString: '$_id' },
          at: '$resolvedAt',
          activity: { $literal: 'Cleaning feedback verified' },
          points: '$credit',
        },
      },
      facet,
    ]);
  } else if (user.role === 'NonHosteller') {
    [data] = await Food.aggregate<Page>([
      { $match: { 'bookings.userId': user.id } },
      { $unwind: '$bookings' },
      {
        $match: {
          'bookings.userId': user.id,
          'bookings.credit': { $gt: 0 },
          'bookings.redeemedAt': { $type: 'date' },
        },
      },
      {
        $project: {
          _id: 0,
          reference: '$bookings._id',
          at: '$bookings.redeemedAt',
          activity: { $literal: 'Food collected' },
          points: '$bookings.credit',
        },
      },
      facet,
    ]);
  }
  return {
    openingBalance,
    balance: openingBalance + (data?.total[0]?.points ?? 0),
    count: data?.total[0]?.count ?? 0,
    entries: data?.entries ?? [],
  };
}

export const pointRoutes = Router();
pointRoutes.get('/eco-points', allow('Hosteller', 'NonHosteller'), async (req, res) => {
  const page = z
    .string()
    .regex(/^[1-9]\d{0,5}$/)
    .transform(Number)
    .parse(req.query.page ?? '1');
  res.json({ page, pageSize: 25, ...(await wallet(res.locals.account, page)) });
});
