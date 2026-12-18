import { z } from 'zod';

export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Keep user-authored content plain, single-line and bounded.
const line = (max, min = 2) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[^\u0000-\u001f\u007f]+$/, 'Use a single line of text.');
const option = z.strictObject({
  label: line(64),
  seconds: z.int().min(5).max(300),
  result: line(320, 5),
});
const options = z
  .array(option)
  .min(2)
  .max(4)
  .refine(
    (items) => new Set(items.map((item) => item.label.toLowerCase())).size === items.length,
    'Each option needs a different name.',
  );

export const drillSchema = z
  .strictObject({
    title: line(70, 4),
    service: line(32).regex(
      /^[a-z0-9][a-z0-9.-]*$/,
      'Use lowercase letters, numbers, dots and hyphens.',
    ),
    severity: z.enum(['SEV 1', 'SEV 2', 'SEV 3']),
    brief: line(200, 10),
    change: line(60),
    rate: z.number().min(1).max(100).multipleOf(0.1),
    target: z.int().min(30).max(900),
    checks: options,
    fixes: options,
    keyCheck: z.int().nonnegative(),
    correctFix: z.int().nonnegative(),
    cause: line(320, 10),
    prevention: line(250, 5),
  })
  .superRefine((d, ctx) => {
    const issue = (key, message) => ctx.addIssue({ code: 'custom', path: [key], message });
    if (!d.checks[d.keyCheck]) issue('keyCheck', 'Select a key check.');
    if (!d.fixes[d.correctFix]) issue('correctFix', 'Select the fix that restores service.');
    if (d.checks[d.keyCheck]?.seconds + d.fixes[d.correctFix]?.seconds > d.target)
      issue('target', 'Allow enough time for the key check and correct fix.');
  });

const index = z.int().min(0).max(3);
export const stepSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('check'), index }),
  z.strictObject({
    kind: z.literal('fix'),
    index,
    citation: index.nullable().default(null),
    note: z.union([line(240, 1), z.literal('')]).default(''),
  }),
]);
export const newRunSchema = z.strictObject({
  drillId: z.string().regex(/^[a-z0-9-]{1,48}$/),
  step: stepSchema,
});
export const advanceSchema = z.strictObject({ revision: z.int().min(1).max(8), step: stepSchema });
export const runIdSchema = z.uuidv4();
