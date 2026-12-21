FROM golang:1.26-bookworm AS build
WORKDIR /src
COPY go.mod go.sum ./
COPY vendor/ ./vendor/
COPY assets/ ./assets/
COPY *.go ./
RUN CGO_ENABLED=0 go build -mod=vendor -buildvcs=false -trimpath -ldflags="-s -w" -o /out/tracksprint . \
    && mkdir -p /out/data

FROM scratch
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=build /usr/share/zoneinfo /usr/share/zoneinfo
COPY --from=build --chown=10001:10001 /out/data/ /data/
COPY --from=build /out/tracksprint /tracksprint
ENV PORT=8080 TRACK_DATA_DIR=/data
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["/tracksprint"]
