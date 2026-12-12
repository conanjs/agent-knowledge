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
