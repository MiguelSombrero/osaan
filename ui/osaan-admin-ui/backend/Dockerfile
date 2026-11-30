FROM node:24.22.3-alpine3.24
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
# Root owns the application files, so the process cannot change them.
COPY . .
EXPOSE 3000
# The node user (1000:1000) that the Node image ships. Numeric, so Kubernetes
# can tell it is not root.
USER 1000:1000
CMD ["node", "src/index.js"]
