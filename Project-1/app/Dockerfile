# Stage 1: Build React + Vite frontend
FROM node:24-alpine AS client-builder
WORKDIR /client
COPY client/package*.json ./
RUN npm ci || npm install
RUN node ./node_modules/esbuild/install.js || true
COPY client/ ./
RUN npm run build

# Stage 2: Production Express API + SQS Worker + Built React Assets
FROM node:24-alpine
WORKDIR /usr/src/app

COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev

COPY src ./src
COPY --from=client-builder /public ./public

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["npm", "start"]
