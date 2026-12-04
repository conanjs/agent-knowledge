# Sources (retrieved 2026-12-04)

The four web pages were fetched with `curl` (HTTP 200 each) into the git-ignored `cache/src/`; the two grpc-go source files were read in the Go module cache (`google.golang.org/grpc@v1.85.0`, the same code the lab built).

| Source | Backs |
|---|---|
| https://grpc.io/docs/guides/custom-name-resolution/ | gRPC uses DNS name resolution by default; target syntax `dns:///host:port`. |
| https://grpc.io/docs/guides/custom-load-balancing/ | `pick_first` is the default and does no load balancing (first address that connects); `round_robin` connects to every address and rotates per RPC; switched in the service config. |
| https://kubernetes.io/docs/concepts/services-networking/service/ | A headless Service (`clusterIP: None`) gets no cluster IP, kube-proxy does not handle it, no load balancing or proxying by the platform; clients connect to the pod they prefer. |
| https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/ | A normal Service's A/AAAA record resolves to the cluster IP; a headless Service's resolves to the IPs of all selected pods, and clients are expected to use the set or round-robin over it. |
| https://github.com/grpc/grpc-go/blob/v1.85.0/internal/resolver/dns/dns_resolver.go | After a successful lookup the DNS resolver waits for `ResolveNow`, and at least `MinResolutionInterval` (30 s) between resolutions; it does not poll on a timer. |
| https://github.com/grpc/grpc-go/blob/v1.85.0/keepalive/keepalive.go | `ServerParameters.MaxConnectionAge`: close a connection after this long by sending a GOAWAY, with ±10 % jitter; default infinity; `MaxConnectionAgeGrace` then forces the close. |
