# The game server on its own. compose.yaml puts HTTPS in front of it. See docs/HOSTING.md.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 DATA_DIR=/data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force && mkdir /data && chown node:node /data
COPY server ./server
COPY campuses ./campuses
COPY public ./public
USER node
VOLUME /data
EXPOSE 4173
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:4173/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "server/index.mjs"]
