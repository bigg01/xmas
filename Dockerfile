# Stage 1: stamp the build version into the page (cache-busts game.js too)
FROM docker.io/library/alpine:3 AS build
ARG VERSION=dev
WORKDIR /site
COPY index.html manifest.json sw.js ./
COPY icons ./icons
COPY guetzli-jagd ./guetzli-jagd
COPY classic ./classic
COPY bestenliste ./bestenliste
RUN sed -i \
      -e "s|game.js?v=[^\"]*|game.js?v=${VERSION}|" \
      -e "s|\(<span id=\"version\">[^<]*\)</span>|\1 · ${VERSION}</span>|" \
      index.html guetzli-jagd/index.html \
 && sed -i "s|^const VERSION = 'dev';|const VERSION = '${VERSION}';|" sw.js

# Stage 2: serve the static files with unprivileged nginx on port 8080
FROM docker.io/nginxinc/nginx-unprivileged:alpine
LABEL org.opencontainers.image.source="https://github.com/bigg01/xmas"
COPY --from=build /site /usr/share/nginx/html
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
