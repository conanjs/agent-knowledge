// Starts or removes the two servers of the lab. Usage: node scripts/docker.mjs up | down
// Images must already be on the machine (postgres:17, redis:8); nothing is pulled.
import { spawnSync } from 'node:child_process';

const sh = (cmd) => {
  console.log(`$ ${cmd}`);
  return spawnSync(cmd, { shell: true, stdio: 'inherit' }).status;
};
const [command] = process.argv.slice(2);
if (command === 'up') {
  sh('docker run -d --pull never --name xsvc-postgres -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=shop -p 127.0.0.1:56500:5432 postgres:17');
  sh('docker run -d --pull never --name xsvc-redis -p 127.0.0.1:56501:6379 redis:8');
  for (let i = 0; i < 30 && sh('docker exec xsvc-postgres pg_isready -U postgres -d shop') !== 0; i++) spawnSync('docker', ['exec', 'xsvc-postgres', 'sleep', '1']);
  console.log('next: cd shop && DATABASE_URL=postgres://postgres:lab@127.0.0.1:56500/shop node src/programs/migrate/main.ts');
} else if (command === 'down') {
  sh('docker rm -f -v xsvc-postgres xsvc-redis');
} else {
  console.error('usage: node scripts/docker.mjs up | down');
  process.exitCode = 2;
}
