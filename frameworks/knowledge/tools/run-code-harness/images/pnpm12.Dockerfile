# Probe image for runtime pnpm12 (frameworks/knowledge/research-agent.design.md §3.6): pnpm 12.21.0 on Node 24.22.1, and
# a local package with a build script, so an install needs no registry. Built once with network access:
#   docker build -t kb-probe-pnpm12:12.21.0 - < pnpm12.Dockerfile
# The fixture /opt/kb/fixtures/kb-build-fixture-1.0.0.tgz (made by `npm pack`) holds kb-build-fixture 1.0.0, whose
# `postinstall` script writes the file `postinstall-ran` into its own package folder. A probe writes a project under
# /tmp (HOME, so pnpm's store and cache go there too) that depends on it, and runs pnpm with --network none.
FROM node:24.22.1-alpine
RUN npm install -g --no-fund --no-audit pnpm@12.21.0 && pnpm --version
WORKDIR /opt/kb/fixtures/kb-build-fixture
RUN echo '{"name":"kb-build-fixture","version":"1.0.0","main":"index.js","scripts":{"postinstall":"node postinstall.js"}}' > package.json \
 && echo "module.exports = 'kb-build-fixture loaded';" > index.js \
 && echo "require('node:fs').writeFileSync(require('node:path').join(__dirname, 'postinstall-ran'), '');" > postinstall.js \
 && npm pack --pack-destination /opt/kb/fixtures
WORKDIR /opt/kb
ENV HOME=/tmp
