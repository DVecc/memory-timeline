FROM node:24-bookworm-slim
WORKDIR /app
COPY server/package*.json ./server/
RUN cd server && npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server ./server
COPY public ./public
RUN mkdir /app/data && chown node:node /app/data
USER node
ENV DEMO_MODE=1 HOST=0.0.0.0 PORT=4000
EXPOSE 4000
CMD ["node", "server/index.js"]
