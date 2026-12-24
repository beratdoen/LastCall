FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0
ENV AUTO_MIGRATE=true

COPY package.json ./
RUN npm install --omit=dev

COPY index.html app.js style.css ./
COPY server ./server
COPY database ./database
COPY scripts ./scripts

RUN npm run build && adduser -D -H lastcall && chown -R lastcall:lastcall /app
USER lastcall

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server/index.js"]
