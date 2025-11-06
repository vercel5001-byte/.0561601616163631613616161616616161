# VidKing Scraper

A Node.js scraper for VidKing.net streaming service, designed for Zeabur deployment.

## Features

- Movie scraping: `/embed/movie/{tmdbId}`
- TV show scraping: `/embed/tv/{tmdbId}/{season}/{episode}`
- Advanced anti-bot detection bypass
- Network request monitoring for m3u8 stream capture
- Puppeteer-based automation with stealth techniques

## API Endpoints

### Movies
```
GET /embed/movie/{tmdbId}
```
Replace `{tmdbId}` with the TMDB movie ID.

**Example:**
```
GET /embed/movie/550
```
Scrapes: `https://www.vidking.net/embed/movie/550`

### TV Series
```
GET /embed/tv/{tmdbId}/{season}/{episode}
```
Specify the show ID, season number, and episode number.

**Example:**
```
GET /embed/tv/1396/1/1
```
Scrapes: `https://www.vidking.net/embed/tv/1396/1/1`

### Health Check
```
GET /health
```
Returns server status.

## Response Format

```json
{
  "success": true,
  "url": "https://www.vidking.net/embed/movie/550",
  "streamUrls": [
    "https://example.com/stream.m3u8"
  ],
  "streamLinks": [
    "https://example.com/stream.m3u8"
  ],
  "totalRequests": 45,
  "streamRequests": 12,
  "playButtonFound": true,
  "timestamp": "2025-11-05T18:52:00.000Z"
}
```

## Local Development

1. Install dependencies:
```bash
npm install
```

2. Start the server:
```bash
npm start
```

3. Server runs on `http://localhost:8080`

## Zeabur Deployment

1. Push to GitHub repository
2. Connect to Zeabur
3. Deploy as Node.js service
4. Set port to 8080

## Environment

- Node.js 18+
- Puppeteer with Chromium
- Express.js server
- CORS enabled for all origins

## Example Usage

```bash
# Test Fight Club
curl http://localhost:8080/embed/movie/550

# Test Breaking Bad S1E1
curl http://localhost:8080/embed/tv/1396/1/1

# Health check
curl http://localhost:8080/health
```
