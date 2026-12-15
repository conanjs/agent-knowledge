#!/bin/sh
# Part E: the edges of the service that need no database or broker: the HTTP
# request and response DTOs, JSON decoding, the external payment provider
# (an httptest server), and configuration. Offline (--network none, GOPROXY=off).
. /lab/scripts/lib.sh
export GOPROXY=off
V=/lab/scripts/variants
mkdir -p /tmp/work /tmp/bin && cp -r /lab/shop /tmp/work/shop && cp -r /lab/alt /tmp/work/alt
cd /tmp/work/shop
go version



section "E1 create-order handler: request DTO, validation, response DTO"
run 'go test -count=1 -v -run "TestCreateHandler|TestUnknownFieldWithoutDisallow|TestDecodeIntoDomainType|TestBodyIsReadOnlyToTheLimit" ./internal/orders | sh /lab/scripts/logs.sh'

section "E2 encoding/json and encoding/json/v2 on the same request bodies"
run 'go test -count=1 -v -run TestJSONv1AndV2 ./internal/orders | sh /lab/scripts/logs.sh'

section "E3 external API: the payments area calls a provider (httptest server)"
run 'go test -count=1 -v ./internal/payments | sh /lab/scripts/logs.sh'

section "E4 configuration: per-owner structs, a fake lookup, all errors at once"
run 'go test -count=1 -race -v ./cmd/api | sh /lab/scripts/logs.sh'
run 'go test -count=1 -v -run TestReaderCollectsEveryError ./internal/platform/env | sh /lab/scripts/logs.sh'
go build -o /tmp/bin/ ./cmd/api ./cmd/worker
echo "# the real binaries with a broken environment (env -i: nothing inherited)"
run 'env -i PAYMENTS_PROVIDER_URL=provider PAYMENTS_TIMEOUT=2sec PAYMENTS_API_KEY=lab-only-api-key /tmp/bin/api'
run 'env -i DATABASE_URL=postgres://lab@db/shop BUS_KIND=nats /tmp/bin/worker'
run 'env -i DATABASE_URL=postgres://lab@db/shop BUS_KIND=kafka WORKER_ROLES=relay,cron /tmp/bin/worker'
echo "# time from start to exit for the first of them, 5 runs, in milliseconds:"
for i in 1 2 3 4 5; do
  a=$(date +%s%N); env -i PAYMENTS_PROVIDER_URL=provider PAYMENTS_TIMEOUT=2sec PAYMENTS_API_KEY=k /tmp/bin/api >/dev/null 2>&1; b=$(date +%s%N)
  printf '%s ' $(( (b - a) / 1000000 ))
done; echo

section "E5 a secret type: what each printing path shows"
run 'go test -count=1 -v -run TestSecretPrinting ./internal/platform/env | sh /lab/scripts/logs.sh'

section "E6 rejected: a package-level configuration variable (module example.com/configstyles)"
cd /tmp/work/alt/configstyles
run 'go test -count=1 -race -run "TestLowLimit|TestHighLimit" ./globalcfg 2>&1 | grep -vE "^(      |  )[a-z/]" | head -40'
run 'for i in 1 2 3 4 5 6 7 8 9 10; do go test -count=1 -run "TestLowLimit|TestHighLimit" ./globalcfg >/dev/null 2>&1 && echo pass || echo fail; done | sort | uniq -c'
run 'go test -count=1 -v -run Seq ./globalcfg 2>&1 | sh /lab/scripts/logs.sh'
run 'go test -count=1 -race -v ./passed 2>&1 | grep -E "^(--- |ok|FAIL)"'
run 'for i in 1 2 3 4 5 6 7 8 9 10; do go test -count=1 -race ./passed >/dev/null 2>&1 && echo pass || echo fail; done | sort | uniq -c'

section "E7 t.Setenv together with t.Parallel"
run 'go test -count=1 -v -run TestParallelThenSetenv ./setenv 2>&1 | grep -E "panic:|^(--- |ok|FAIL)" | head -5'
run 'go test -count=1 -v -run TestSetenvThenParallel ./setenv 2>&1 | grep -E "panic:|^(--- |ok|FAIL)" | head -5'
run 'go test -count=1 -v -run TestSetenvAlone ./setenv 2>&1 | grep -E "panic:|^(--- |ok|FAIL)"'

section "E8 rejected: os.Getenv while a request is handled"
go build -o /tmp/bin/lazyapi ./cmd/lazyapi
env -i /tmp/bin/lazyapi > /tmp/lazy.log 2>&1 &
pid=$!
sleep 1
cat /tmp/lazy.log
run 'curl -s -o /dev/null -w "GET /healthz -> %{http_code}\n" http://127.0.0.1:8099/healthz'
run 'curl -s -w " -> %{http_code}\n" -X POST http://127.0.0.1:8099/pay'
kill $pid

section "E9 one configuration library: github.com/caarlos0/env/v11"
cd /tmp/work/alt/configlibs
run 'grep caarlos go.mod'
run 'go test -count=1 -v . 2>&1 | sh /lab/scripts/logs.sh'
