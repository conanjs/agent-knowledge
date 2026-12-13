# Stage 1: build a static binary with the full Go image.
FROM golang:1.27.4 AS build
WORKDIR /src
COPY go.mod ./
COPY *.go ./
ENV CGO_ENABLED=0
RUN go build -trimpath -ldflags="-s -w" -o /out/app . \
 && go build -trimpath -ldflags="-s -w" -tags timetzdata -o /out/app-tz . \
 && ls -l /out
# A passwd/group entry for the non-root user, so os/user can name it.
RUN echo 'nonroot:x:65532:65532:nonroot:/home/nonroot:/sbin/nologin' > /out/passwd \
 && echo 'nonroot:x:65532:' > /out/group

# Stage 2a: the binary alone on an empty image.
FROM scratch AS minimal
COPY --from=build /out/app /app
ENTRYPOINT ["/app"]
CMD ["serve"]

# Stage 2b: the binary plus CA certificates, embedded tzdata and a non-root user.
FROM scratch AS hardened
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=build /out/passwd /etc/passwd
COPY --from=build /out/group /etc/group
COPY --from=build /out/app-tz /app
USER 65532:65532
EXPOSE 8080
HEALTHCHECK --interval=2s --timeout=1s --start-period=1s --retries=2 CMD ["/app", "health"]
ENTRYPOINT ["/app"]
CMD ["serve"]

# Stage 2c and 2d (added 2026-12-13): the plain binary (no timetzdata, no passwd
# or certificates copied) on distroless static, which brings its own CA bundle,
# tzdata and passwd. Tag and digest as pulled on 2026-12-13.
FROM gcr.io/distroless/static-debian13:latest@sha256:4c2cd1dee442c9a99924a378c7c126fac8fef14771579ef567c3f2bdd7a5122a AS distroless
COPY --from=build /out/app /app
ENTRYPOINT ["/app"]
CMD ["serve"]

FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5 AS distroless-nonroot
COPY --from=build /out/app /app
ENTRYPOINT ["/app"]
CMD ["serve"]

# Stage 2e and 2f (added 2026-12-13): the same plain binary on the distroless
# :debug tags, which add a busybox shell. For debugging only. Tag and digest as
# pulled on 2026-12-13.
FROM gcr.io/distroless/static-debian13:debug@sha256:a97e59debfbb00f104068c1de7d9c6d4163abc117d437d97797ba31b14e9ce9f AS distroless-debug
COPY --from=build /out/app /app
ENTRYPOINT ["/app"]
CMD ["serve"]

FROM gcr.io/distroless/static-debian13:debug-nonroot@sha256:3e7f48d714a3298b4df1a69fbc8809dd6fadd16c306838862fffc2895b168158 AS distroless-debug-nonroot
COPY --from=build /out/app /app
ENTRYPOINT ["/app"]
CMD ["serve"]
