FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git openssh-client && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY application.mjs firestore.mjs http.mjs index.mjs amazon-csv.mjs replenishment.mjs conversation.mjs tools.mjs life-reading.mjs life-writing.mjs calendar.mjs alcohol-reading.mjs news.mjs ./
USER node
ENV NODE_ENV=production
CMD ["node", "index.mjs"]
