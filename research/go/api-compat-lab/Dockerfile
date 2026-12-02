FROM golang:1.27.4@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5
RUN go install honnef.co/go/tools/cmd/staticcheck@2026.2.2 && go install golang.org/x/exp/cmd/apidiff@v0.0.0-20261201173642-769317750722 && go clean -cache
