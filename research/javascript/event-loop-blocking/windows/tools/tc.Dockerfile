# tc.Dockerfile: the image that holds `tc` (iproute2) for the shaped-network cases (T-106, approved by V on 2026-12-03).
# Built as: docker build -t r1203-t106-tc:local -f tc.Dockerfile .   (base: the local alpine:latest, Alpine 3.24.4,
# sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf). The one download is the Alpine package
# iproute2-tc from Alpine's official repository (apk checks the repository index signature and each package's checksum).
FROM alpine
RUN apk add --no-cache iproute2-tc
