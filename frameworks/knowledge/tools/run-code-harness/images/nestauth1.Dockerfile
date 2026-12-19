# Probe image for runtime nestauth1 (frameworks/knowledge/research-agent.design.md §3.6): @nestjs/authentication 1.0.0 on
# NestJS 12.6.3 (@nestjs/common, @nestjs/core, @nestjs/platform-express), next to next 16.5.2 for a web app in front of
# the API. It extends the next16 image, so build that first. Built once with network access:
#   docker build -t kb-probe-nestauth1:1.0.0 - < nestauth1.Dockerfile
# No TypeScript compiler: a probe applies Nest's decorators by hand with Reflect.decorate. /node_modules links to the
# packages, so the probe requires them by name; probes then run in it with --network none (loopback only).
FROM kb-probe-next16:16.5.2
RUN npm install --no-fund --no-audit --save-exact @nestjs/authentication@1.0.0 @nestjs/common@12.6.3 @nestjs/core@12.6.3 \
    @nestjs/platform-express@12.6.3 reflect-metadata@0.2.2 rxjs@7.8.2 \
 && node -e "for (const p of ['@nestjs/authentication','@nestjs/core','next']) console.log(p, require('./node_modules/' + p + '/package.json').version)"
RUN ln -s /opt/kb/node_modules /node_modules
