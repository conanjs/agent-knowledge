// C9: the same three wrong variables given to five libraries. How many problems does each report in one run?
// Input: HTTP_PORT=eighty (not a number), DB_PASSWORD unset (required), PAYMENTS_TIMEOUT_MS=soon (not a number).
const vars = { HTTP_PORT: 'eighty', PAYMENTS_TIMEOUT_MS: 'soon', DB_HOST: '127.0.0.1' };
const version = (name) => require(`${name}/package.json`).version;
const report = (name, problems) => console.log(`${name.padEnd(46)} -> ${problems.length} of 3: ${problems.join(' | ')}`);

// zod
{
  const { z } = require('zod');
  const schema = z.object({ HTTP_PORT: z.coerce.number().int(), DB_PASSWORD: z.string(), PAYMENTS_TIMEOUT_MS: z.coerce.number().int() });
  const result = schema.safeParse(vars);
  report(`zod ${require('zod/package.json').version} safeParse`, result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
}
// joi
{
  const Joi = require('joi');
  const schema = Joi.object({ HTTP_PORT: Joi.number().integer().required(), DB_PASSWORD: Joi.string().required(), PAYMENTS_TIMEOUT_MS: Joi.number().integer().required() }).unknown();
  report(`joi ${version('joi')} validate (default)`, schema.validate(vars).error.details.map((d) => d.message));
  report(`joi ${version('joi')} validate({ abortEarly: false })`, schema.validate(vars, { abortEarly: false }).error.details.map((d) => d.message));
}
// envalid
{
  const { cleanEnv, port, str, num } = require('envalid');
  let seen = [];
  cleanEnv(vars, { HTTP_PORT: port(), DB_PASSWORD: str(), PAYMENTS_TIMEOUT_MS: num() }, { reporter: ({ errors }) => (seen = Object.entries(errors).map(([k, e]) => `${k}: ${e.message}`)) });
  report(`envalid ${version('envalid')} cleanEnv (own reporter)`, seen);
}
// env-var
{
  const env = require('env-var').from(vars);
  const problems = [];
  try {
    env.get('HTTP_PORT').required().asPortNumber();
    env.get('DB_PASSWORD').required().asString();
    env.get('PAYMENTS_TIMEOUT_MS').required().asIntPositive();
  } catch (error) {
    problems.push(error.message);
  }
  report(`env-var ${version('env-var')} get().required().asX()`, problems);
}
// convict
{
  const convict = require('convict');
  const config = convict({
    port: { format: 'port', default: null, env: 'HTTP_PORT' },
    dbPassword: { format: (v) => { if (typeof v !== 'string' || v === '') throw new Error('must be set'); }, default: null, env: 'DB_PASSWORD', sensitive: true },
    timeoutMs: { format: 'nat', default: null, env: 'PAYMENTS_TIMEOUT_MS' },
  }, { env: vars, args: [] });
  let problems = [];
  try {
    config.validate({ allowed: 'strict' });
  } catch (error) {
    problems = error.message.split('\n');
  }
  report(`convict ${version('convict')} validate()`, problems);
}
