// One environment with four problems, given to every loader.
export const brokenEnv = {
  HTTP_PORT: 'abc', // not a port
  // DATABASE_URL is missing
  DATABASE_POOL_MAX: 'many', // not a number
  PAYMENTS_PROVIDER_URL: 'not a url',
};
export const PROBLEMS = 4;
