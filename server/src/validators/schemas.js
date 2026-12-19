const { z } = require('zod');

const ENVS = ['dev', 'staging', 'prod'];
const OPERATORS = ['equals', 'not_equals', 'contains', 'starts_with', 'ends_with', 'in'];

const email = z.string().trim().toLowerCase().email('Enter a valid email address');

const register = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email,
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
});

const login = z.object({ email, password: z.string().min(1, 'Password is required') });

const flagKey = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(60)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, 'Use lowercase letters, numbers, - or _ (e.g. new-checkout)');

const createFlag = z.object({
  key: flagKey,
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  description: z.string().trim().max(500).optional().default(''),
});

const updateFlag = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(500).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide a name or description to update' });

const rule = z
  .object({
    attribute: z.string().trim().min(1, 'Attribute is required').max(60),
    operator: z.enum(OPERATORS),
    value: z.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)]),
  })
  .superRefine((r, ctx) => {
    if (r.operator === 'in' && !Array.isArray(r.value)) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'The "in" operator needs a list of values' });
    }
    if (r.operator !== 'in' && Array.isArray(r.value)) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'Only the "in" operator accepts a list' });
    }
  });

const envConfig = z
  .object({
    enabled: z.boolean().optional(),
    rolloutPercentage: z.number().int('Rollout must be a whole number').min(0).max(100).optional(),
    rules: z.array(rule).max(20).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one setting to change' });

const importedEnvironment = z.object({
  enabled: z.boolean(),
  rolloutPercentage: z.number().int('Rollout must be a whole number').min(0).max(100),
  rules: z.array(rule).max(20),
});

const importFlags = z.object({
  version: z.literal(1),
  flags: z.array(z.object({
    key: flagKey,
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    description: z.string().trim().max(500).optional().default(''),
    archived: z.boolean().optional().default(false),
    killed: z.boolean().optional().default(false),
    environments: z.object({
      dev: importedEnvironment,
      staging: importedEnvironment,
      prod: importedEnvironment,
    }),
  })).min(1, 'Import must contain at least one flag'),
});

const kill = z.object({ killed: z.boolean() });
const archive = z.object({ archived: z.boolean() });

const userContext = z
  .object({
    id: z.union([z.string().min(1), z.number()]).optional(),
    email: z.string().optional(),
    attributes: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
  })
  .passthrough();

const evaluateOne = z.object({
  flag: z.string().trim().min(1, 'flag is required'),
  environment: z.enum(ENVS).optional(),
  user: userContext.optional().default({}),
});

const evaluateAll = z.object({
  environment: z.enum(ENVS).optional(),
  user: userContext.optional().default({}),
});

const playground = z.object({
  flag: z.string().trim().min(1, 'flag is required'),
  environment: z.enum(ENVS),
  user: userContext.optional().default({}),
});

const createKey = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  environment: z.enum(ENVS),
});

module.exports = {
  ENVS,
  register, login, createFlag, updateFlag, envConfig, importFlags, kill, archive,
  evaluateOne, evaluateAll, playground, createKey,
};
