FROM node:22-alpine
LABEL "language"="nodejs"
WORKDIR /app

# Install system dependencies for Puppeteer
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-dejavu

COPY . .
RUN npm install --legacy-peer-deps

EXPOSE 8080
CMD ["npm", "start"]
