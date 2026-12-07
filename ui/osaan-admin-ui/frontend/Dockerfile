FROM node:26.14.0-alpine3.24 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.31.10-alpine3.24 AS production
COPY nginx.conf /etc/nginx/nginx.conf
COPY default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080
# The nginx user that the image ships. Numeric, so Kubernetes can tell it is
# not root.
USER 101:101
