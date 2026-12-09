FROM node:26.14.0-alpine3.24
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
# Root owns the application files, so the process cannot change them.
COPY . .
EXPOSE 3000
# The image's node user; numeric for runAsNonRoot.
USER 1000:1000
CMD ["node", "src/index.js"]
