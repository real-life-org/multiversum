FROM node:24-alpine
WORKDIR /app
COPY server.mjs ./
COPY inhalt ./inhalt
COPY public ./public
COPY seed ./seed
ENV PORT=8130 DATEN=/daten
USER node
EXPOSE 8130
CMD ["node", "server.mjs"]
