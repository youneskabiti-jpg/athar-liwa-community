FROM node:24-bookworm-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY build.mjs server.mjs qr.mjs athar-ai-market.mjs athar-ai-insights.mjs athar-ai-intent.mjs ./
COPY public/ public/
COPY drizzle/ drizzle/
COPY drizzle-preview/ drizzle-preview/
COPY drizzle-production/ drizzle-production/
COPY railway/commerce-preview/*.sql railway/commerce-preview/
COPY vendor/qrcode/ vendor/qrcode/
RUN node build.mjs
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=builder /app/node_modules/ node_modules/
COPY --from=builder /app/dist/server/ dist/server/
COPY --from=builder /app/dist/drizzle/ dist/drizzle/
COPY --from=builder /app/dist/drizzle-preview/ dist/drizzle-preview/
COPY --from=builder /app/dist/drizzle-commerce-review/ dist/drizzle-commerce-review/
COPY --from=builder /app/dist/drizzle-commerce-production/ dist/drizzle-commerce-production/
COPY vendor/qrcode/NOTICE vendor/qrcode/APACHE-2.0.txt /app/licenses/qrcode/
COPY railway/server.mjs railway/sqlite.mjs railway/
COPY railway/commerce-preview/review-http.mjs railway/commerce-preview/invite-auth.mjs railway/commerce-preview/order-stock.mjs railway/commerce-preview/
COPY railway/owner-commerce-preview/owner-overview.mjs railway/owner-commerce-preview/
COPY railway/main-storefront/main-http.mjs railway/main-storefront/main-ui.mjs railway/main-storefront/main.css railway/main-storefront/index.html railway/main-storefront/
RUN printf '{"type":"module"}\n' > package.json
ENV NODE_ENV=production ATHAR_RUNTIME=railway
CMD ["node","railway/server.mjs"]
