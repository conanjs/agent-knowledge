# A one-file image: the static busybox binary from the already-pulled rancher/k3s image.
# Pods run "/bin/busybox --install -s /bin" first to create the applet links (sh, cat, sleep...).
FROM rancher/k3s:v1.36.7-k3s1 AS k3s
FROM scratch
COPY --from=k3s /bin/busybox /bin/busybox
ENTRYPOINT ["/bin/busybox"]
