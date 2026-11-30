FROM node:24.22.3-alpine3.24 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.30.8-alpine3.24 AS production
# The image's own entrypoint renders /etc/nginx/templates/*.template into
# conf.d at start; only API_URL is substituted, so nginx's $uri and $host stay.
# The nginx user (101) must be able to write that file.
RUN rm /etc/nginx/conf.d/default.conf && chown 101:101 /etc/nginx/conf.d
COPY nginx.conf /etc/nginx/nginx.conf
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

ENV API_URL=http://localhost:3001/api \
    NGINX_ENVSUBST_FILTER=^API_URL$

EXPOSE 8080
# The nginx user that the image ships. Numeric, so Kubernetes can tell it is
# not root.
USER 101:101
