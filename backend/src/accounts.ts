import mongoose from 'mongoose';
import { z } from 'zod';
import { hash, Algorithm } from '@node-rs/argon2';
const roles = ['Hosteller', 'NonHosteller', 'Warden', 'StaffLeader', 'MessAdmin'] as const;
export type Role = (typeof roles)[number];
const shifts = ['Morning', 'Afternoon', 'Evening'] as const;
const batch = z.strictObject({
  label: z
    .string()
    .trim()
    .overwrite((s) => s.replace(/ +/g, ' '))
    .min(2)
    .max(36)
    .regex(/^[\p{L}\p{N} .'-]+$/u),
  shift: z.enum(shifts),
  workers: z.number().int().min(1).max(99),
});
const schema = new mongoose.Schema(
  {
    email: { type: String, unique: true, required: true },
    name: { type: String, required: true },
    role: { type: String, enum: roles, required: true },
    batch: {
      type: new mongoose.Schema(
        {
          label: { type: String, required: true },
          shift: { type: String, enum: shifts, required: true },
          workers: { type: Number, required: true, min: 1, max: 99 },
        },
        { _id: false },
      ),
      required: function () {
        return this.role === 'StaffLeader';
      },
    },
    batchKey: { type: String, unique: true, sparse: true, select: false },
    passwordHash: { type: String, select: false, required: true },
    ecoPoints: { type: Number, default: 0, min: 0 },
    version: { type: Number, default: 0 },
  },
  { timestamps: true },
);
export const User = mongoose.model('User', schema);
export const login = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(1).max(128),
});
export const registration = login.extend({
  name: z
    .string()
    .trim()
    .min(2)
    .max(70)
    .regex(/^[\p{L}][\p{L}\p{M} .'-]*$/u),
  role: z.enum(['Hosteller', 'NonHosteller']),
  password: z
    .string()
    .max(128)
    .refine((p) => p.trim().length >= 12),
});
export const passwordOptions = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export type Account = InstanceType<typeof User>;
export const operator = registration.extend({ role: z.enum(['Warden', 'MessAdmin']) });
export const staff = registration.extend({ role: z.literal('StaffLeader'), batch });
export async function createAccount(
  input: z.infer<typeof registration> | z.infer<typeof operator> | z.infer<typeof staff>,
) {
  const { password, ...profile } = input;
  const passwordHash = await hash(password, passwordOptions);
  return User.create({
    ...profile,
    passwordHash,
    batchKey: input.role === 'StaffLeader' ? input.batch.label.toLowerCase() : undefined,
  });
}
