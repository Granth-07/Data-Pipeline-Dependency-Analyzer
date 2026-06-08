# ════════════════════════════════════════════════════════════
# Stage 1: Builder — compile the Vite/React app
# ════════════════════════════════════════════════════════════
FROM node:20-alpine AS builder

# Build-time arg: baked into the JS bundle at build time
ARG VITE_API_BASE_URL=http://localhost/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

WORKDIR /app

# Install dependencies first (layer caching)
COPY package*.json ./
RUN npm ci --silent

# Copy source and build
COPY . .
RUN npm run build


# ════════════════════════════════════════════════════════════
# Stage 2: Dev Server — used in docker-compose for hot reload
# ════════════════════════════════════════════════════════════
FROM node:20-alpine AS development

ARG VITE_API_BASE_URL=http://localhost/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

WORKDIR /app

COPY package*.json ./
RUN npm ci --silent

COPY . .

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]


# ════════════════════════════════════════════════════════════
# Stage 3: Production — serve compiled dist via Nginx
# ════════════════════════════════════════════════════════════
FROM nginx:1.25-alpine AS production

# Copy compiled assets from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Nginx config for SPA routing (all paths → index.html)
RUN printf 'server {\n\
    listen 80;\n\
    root /usr/share/nginx/html;\n\
    index index.html;\n\
    location / {\n\
        try_files $uri $uri/ /index.html;\n\
    }\n\
}\n' > /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
