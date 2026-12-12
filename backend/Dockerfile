FROM docker.io/golang:1.21-alpine AS builder

WORKDIR /app
COPY go.mod ./
RUN go mod download
COPY *.go ./
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /xmas-backend

FROM docker.io/alpine:3
LABEL org.opencontainers.image.source="https://github.com/bigg01/xmas"
RUN apk --no-cache add ca-certificates \
 && mkdir -p /app/data \
 && chown 65534:65534 /app/data
COPY --from=builder /xmas-backend /usr/local/bin/xmas-backend
# Run as "nobody"; rankings are written to /app/data (a PVC in k8s)
USER 65534:65534
EXPOSE 8080
CMD ["/usr/local/bin/xmas-backend"]
