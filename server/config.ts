import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production']).default('development'),
  PORT: z.coerce.number().int().default(8787),
  HOST: z.string().default('127.0.0.1'),
  DATA_DIR: z.string().default('./data/app'),
  ALLOWED_USERS: z
    .string()
    .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
    .pipe(z.array(z.string()).min(1)),
  DEV_USER: z.string().optional(),
});

export type Config = z.infer<typeof schema>;

/** Throws with a readable message if the environment is invalid. */
export function parseConfig(env: Record<string, string | undefined>): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

function load(): Config {
  try {
    return parseConfig(process.env);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(1);
  }
}

export const config = load();
