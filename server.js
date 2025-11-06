import express from 'express';
import puppeteer from 'puppeteer';
import cors from 'cors';

const app = express();
const PORT = 8080;

// CORS configuration
const corsOptions = {
  origin: '*',
  credentials: false,
  optionsSuccessStatus: 200
};

app.use(cors(corsOptions));
app.use(express.json());

// VidKing movie endpoint
app.get('/embed/movie/:tmdbId', async (req, res) => {
    const { tmdbId } = req.params;
    
    if (!tmdbId) {
        return res.status(400).json({ success: false, error: 'TMDB ID is required' });
    }

    try {
        const url = `https://www.vidking.net/embed/movie/${tmdbId}`;
        console.log(`🎬 VidKing Movie Scraping: ${url}`);
        
        const result = await scrapeVidKing(url);
        
        // Format response for movies
        const response = {
            id: tmdbId,
            type: 'movie',
            stream: result.streamUrls && result.streamUrls.length > 0 ? result.streamUrls[0] : null
        };
        
        res.json(response);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// VidKing TV endpoint
app.get('/embed/tv/:tmdbId/:season/:episode', async (req, res) => {
    const { tmdbId, season, episode } = req.params;
    
    if (!tmdbId || !season || !episode) {
        return res.status(400).json({ success: false, error: 'TMDB ID, season, and episode are required' });
    }

    try {
        const url = `https://www.vidking.net/embed/tv/${tmdbId}/${season}/${episode}`;
        console.log(`🎬 VidKing TV Scraping: ${url}`);
        
        const result = await scrapeVidKing(url);
        
        // Format response for TV shows
        const response = {
            id: tmdbId,
            type: 'tv show',
            season: parseInt(season),
            episode: parseInt(episode),
            stream: result.streamUrls && result.streamUrls.length > 0 ? result.streamUrls[0] : null
        };
        
        res.json(response);
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

async function scrapeVidKing(url) {
    let browser;
    try {
        console.log(`🌐 VidKing Scraping: ${url}`);
        
        browser = await puppeteer.launch({
            headless: "new", // Use new headless mode
            executablePath: process.platform === 'win32' ? undefined : '/usr/bin/chromium-browser', // Use system Chromium on Alpine, default on Windows
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--disable-web-security',
                '--disable-features=VizDisplayCompositor',
                '--disable-blink-features=AutomationControlled',
                '--no-first-run',
                '--disable-default-apps',
                '--disable-popup-blocking',
                '--disable-prompt-on-repost',
                '--disable-hang-monitor',
                '--disable-sync',
                '--disable-translate',
                '--disable-background-timer-throttling',
                '--disable-renderer-backgrounding',
                '--disable-backgrounding-occluded-windows',
                '--disable-ipc-flooding-protection',
                '--disable-extensions',
                '--disable-plugins',
                '--disable-images',
                '--mute-audio',
                '--memory-pressure-off',
                '--max_old_space_size=512',
                '--disable-background-networking',
                '--disable-background-sync',
                '--disable-client-side-phishing-detection',
                '--disable-component-extensions-with-background-pages',
                '--disable-default-apps',
                '--disable-desktop-notifications',
                '--disable-domain-reliability',
                '--disable-features=TranslateUI',
                '--disable-ipc-flooding-protection',
                '--no-default-browser-check',
                '--no-pings',
                '--aggressive-cache-discard'
            ],
            timeout: 60000,
            protocolTimeout: 60000
        });
        
        const page = await browser.newPage();
        
        // Block resource loading to save memory and bandwidth
        await page.setRequestInterception(true);
        page.on('request', (request) => {
            const resourceType = request.resourceType();
            const url = request.url();
            
            // Block media files, images, fonts, and other heavy resources
            if (['image', 'media', 'font', 'texttrack', 'object', 'beacon', 'csp_report', 'imageset'].includes(resourceType)) {
                request.abort();
                return;
            }
            
            // Block video/audio files by URL patterns (but allow m3u8 playlists)
            if (url.match(/\.(mp4|webm|ogg|mp3|wav|flv|avi|mov|wmv|mkv|m4v|3gp|ts)(\?.*)?$/i) && !url.includes('m3u8')) {
                request.abort();
                return;
            }
            
            // Block large JavaScript libraries and ads
            if (url.includes('google-analytics') || url.includes('googletagmanager') || 
                url.includes('facebook.net') || url.includes('doubleclick') ||
                url.includes('googlesyndication') || url.includes('adsystem')) {
                request.abort();
                return;
            }
            
            // Allow only essential resources
            request.continue();
        });
        
        // Advanced stealth techniques
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
        
        // Remove webdriver property
        await page.evaluateOnNewDocument(() => {
            Object.defineProperty(navigator, 'webdriver', {
                get: () => undefined,
            });
        });
        
        // Override plugins and languages
        await page.evaluateOnNewDocument(() => {
            Object.defineProperty(navigator, 'plugins', {
                get: () => [1, 2, 3, 4, 5],
            });
            Object.defineProperty(navigator, 'languages', {
                get: () => ['en-US', 'en'],
            });
        });
        
        // Set realistic viewport
        await page.setViewport({ width: 1366, height: 768 });
        
        await page.evaluateOnNewDocument(() => {
            Object.defineProperty(screen, 'width', { get: () => 1920 });
            Object.defineProperty(screen, 'height', { get: () => 1080 });
        });
        
        // Capture network requests for streaming URLs
        const networkRequests = [];
        const allRequests = [];
        let foundStream = false;
        
        // Set up network monitoring with immediate return on m3u8
        page.on('response', async response => {
            const responseUrl = response.url();
            allRequests.push(responseUrl);
            
            // Look for m3u8 streams specifically (priority)
            if (responseUrl.includes('m3u8')) {
                networkRequests.push(responseUrl);
                foundStream = true;
                console.log(`🎬 M3U8 FOUND! Immediate capture: ${responseUrl}`);
                return; // Skip other processing for speed
            }
            
            // Look for other streaming URLs
            if (responseUrl.includes('playlist') || responseUrl.includes('.ts') || 
                responseUrl.includes('master') || responseUrl.includes('index') || responseUrl.includes('stream') ||
                responseUrl.includes('.mp4') || responseUrl.includes('.webm') || responseUrl.includes('.mkv') ||
                responseUrl.includes('.avi') || responseUrl.includes('.mov') || responseUrl.includes('.flv') ||
                responseUrl.includes('blob:') || responseUrl.includes('data:') || responseUrl.includes('manifest') ||
                responseUrl.includes('chunk') || responseUrl.includes('segment') || responseUrl.includes('video') ||
                responseUrl.includes('media') || responseUrl.includes('hls') || responseUrl.includes('dash')) {
                networkRequests.push(responseUrl);
                console.log(`🎬 Found potential stream: ${responseUrl}`);
                
                if (responseUrl.includes('.mp4') || responseUrl.includes('.webm') || 
                    responseUrl.includes('blob:') || responseUrl.includes('playlist')) {
                    foundStream = true;
                    console.log(`✅ Stream captured! ${responseUrl}`);
                }
            }
            
            // Check response headers for streaming content
            try {
                const contentType = response.headers()['content-type'] || '';
                if (contentType.includes('application/vnd.apple.mpegurl') || 
                    contentType.includes('application/x-mpegURL') ||
                    contentType.includes('video/mp2t')) {
                    networkRequests.push(responseUrl);
                    console.log(`📺 Found stream by content-type: ${responseUrl}`);
                    foundStream = true;
                }
            } catch (e) {
                // Ignore errors
            }
        });
        
        // Navigate to VidKing URL
        console.log(`🌐 Navigating to: ${url}`);
        
        // Use domcontentloaded for faster response with better error handling
        try {
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        } catch (navigationError) {
            console.log(`⚠️ Navigation error: ${navigationError.message}`);
            // Try with networkidle0 as fallback
            await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });
        }
        
        // Immediate check for m3u8 - exit as soon as found
        let checkCount = 0;
        const maxChecks = 8; // Max 4 seconds
        
        while (checkCount < maxChecks) {
            await new Promise(resolve => setTimeout(resolve, 500));
            checkCount++;
            
            // Check for m3u8 URLs immediately
            const m3u8Found = networkRequests.filter(url => url.includes('m3u8'));
            if (m3u8Found.length > 0) {
                console.log(`🚀 M3U8 found after ${checkCount * 500}ms! Exiting immediately.`);
                
                // Close browser immediately to free memory
                try {
                    await browser.close();
                } catch (e) {
                    console.log('Browser already closed');
                }
                
                const streamUrls = [...new Set(m3u8Found)]
                    .map(url => {
                        try {
                            return decodeURIComponent(url);
                        } catch {
                            return url;
                        }
                    });

                return {
                    success: true,
                    streamUrls: streamUrls,
                    streamLinks: streamUrls,
                    totalRequests: allRequests.length,
                    streamRequests: networkRequests.length,
                    playButtonFound: false,
                    fastExit: true,
                    exitTime: `${checkCount * 500}ms`,
                    timestamp: new Date().toISOString()
                };
            }
        }
        
        // VidKing-specific play button selectors
        const playSelectors = [
            '.play-icon-main',           // Common pattern
            '.play-button',              
            '.play-btn',
            '[class*="play"]',
            '[class*="Play"]',
            // Video player overlays
            '.video-overlay',
            '.player-overlay',
            '[class*="overlay"]',
            // Center play buttons
            '.center-play',
            '.big-play-button',
            '.vjs-big-play-button',
            '.plyr__control--overlaid',
            // SVG play icons
            'svg path[d*="M8,5.14V19.14L19,12.14L8,5.14Z"]',
            'svg path[d*="M3 22v-20l18 10-18 10z"]',
            'svg path[d*="m7 4 10 6L7 16V4z"]',
            // Generic interactive elements
            'button[type="button"]',
            'div[role="button"]',
            '[aria-label="Play"]',
            '[aria-label*="play" i]',
            '[title*="play" i]',
            // Fallback
            'button',
            'div[onclick]',
            '[class*="btn"]'
        ];
        
        let playButtonFound = false;
        
        // Try to find and click play button
        for (let attempt = 0; attempt < 3; attempt++) {
            console.log(`🔍 Play button detection attempt ${attempt + 1}/3`);
            
            // Log page content for debugging
            const pageContent = await page.evaluate(() => {
                return {
                    title: document.title,
                    buttons: Array.from(document.querySelectorAll('button')).map(b => ({
                        text: b.textContent?.trim(),
                        className: b.className,
                        id: b.id
                    })).slice(0, 5),
                    divs: Array.from(document.querySelectorAll('div[class*="play"], div[class*="Play"]')).map(d => ({
                        className: d.className,
                        id: d.id
                    })).slice(0, 5)
                };
            });
            console.log('📄 Page content:', JSON.stringify(pageContent, null, 2));
            
            for (const selector of playSelectors) {
                try {
                    const elements = await page.$$(selector);
                    if (elements.length > 0) {
                        console.log(`🎯 Found ${elements.length} elements for selector: ${selector}`);
                    }
                    
                    for (let i = 0; i < elements.length; i++) {
                        const element = elements[i];
                        try {
                            const isVisible = await element.isIntersectingViewport();
                            const boundingBox = await element.boundingBox();
                            
                            if (isVisible && boundingBox && boundingBox.width > 0 && boundingBox.height > 0) {
                                console.log(`🎮 Attempting click on element ${i+1}: ${selector}`);
                                console.log(`📍 Element position: x=${boundingBox.x}, y=${boundingBox.y}, w=${boundingBox.width}, h=${boundingBox.height}`);
                                
                                try {
                                    // Scroll into view first
                                    await element.evaluate(el => el.scrollIntoView({behavior: 'smooth', block: 'center'}));
                                    await new Promise(resolve => setTimeout(resolve, 1000));
                                    
                                    // Direct click
                                    await element.click();
                                    console.log(`✅ Direct click successful on: ${selector}`);
                                    playButtonFound = true;
                                } catch (e) {
                                    try {
                                        // Coordinate click
                                        await page.click(selector);
                                        console.log(`✅ Coordinate click successful on: ${selector}`);
                                        playButtonFound = true;
                                    } catch (e2) {
                                        // JavaScript click
                                        await element.evaluate(el => el.click());
                                        console.log(`✅ JavaScript click successful on: ${selector}`);
                                        playButtonFound = true;
                                    }
                                }
                                
                                if (playButtonFound) {
                                    // Quick check if stream found after click
                                    await new Promise(resolve => setTimeout(resolve, 1000));
                                    if (foundStream) {
                                        console.log(`🚀 Stream found immediately after click!`);
                                        break;
                                    }
                                    await new Promise(resolve => setTimeout(resolve, 2000)); // Reduced wait time
                                    break;
                                }
                            }
                        } catch (clickError) {
                            console.log(`❌ Click failed on ${selector}: ${clickError.message}`);
                        }
                    }
                    if (playButtonFound) break;
                } catch (error) {
                    // Continue to next selector
                }
            }
            
            if (playButtonFound) {
                console.log(`🎉 Play button found and clicked on attempt ${attempt + 1}`);
                break;
            }
            
            await new Promise(resolve => setTimeout(resolve, 3000)); // Wait between attempts
        }
        
        if (!playButtonFound) {
            console.log('No play button found, trying to trigger video play events');
            await page.evaluate(() => {
                // Try to find and interact with any video elements
                const videos = document.querySelectorAll('video');
                videos.forEach(video => {
                    video.click();
                    video.play().catch(() => {});
                });
                
                // Try to find iframes and interact with them
                const iframes = document.querySelectorAll('iframe');
                iframes.forEach(iframe => {
                    try {
                        iframe.click();
                    } catch (e) {}
                });
            });
        }
        
        // Minimal wait for stream capture - most streams are found immediately
        if (!foundStream) {
            console.log('⏳ Brief wait for stream capture...');
            let waitTime = 0;
            const maxWaitTime = 5000; // Reduced to 5 seconds max
            const checkInterval = 1000; // Check every 1 second
            
            while (waitTime < maxWaitTime && !foundStream) {
                await new Promise(resolve => setTimeout(resolve, checkInterval));
                waitTime += checkInterval;
                
                if (networkRequests.length > 0) {
                    const m3u8Links = networkRequests.filter(url => url.includes('m3u8'));
                    if (m3u8Links.length > 0) {
                        foundStream = true;
                        console.log(`🚀 M3U8 found during wait! Breaking early.`);
                        break;
                    }
                }
            }
        }
        
        console.log(`📊 Final: ${allRequests.length} total requests, ${networkRequests.length} potential streams`);
        
        await browser.close();
        
        // Filter and clean streaming URLs
        const streamUrls = [...new Set(networkRequests)]
            .filter(url => url && url.includes('m3u8'))
            .map(url => {
                try {
                    return decodeURIComponent(url);
                } catch {
                    return url;
                }
            });

        console.log(`🎬 VidKing result: Found ${streamUrls.length} m3u8 streams`);
        streamUrls.forEach((url, i) => {
            console.log(`  ${i + 1}. ${url}`);
        });

        return {
            success: streamUrls.length > 0,
            streamUrls: streamUrls,
            streamLinks: streamUrls, // Frontend compatibility
            totalRequests: allRequests.length,
            streamRequests: networkRequests.length,
            playButtonFound: playButtonFound,
            timestamp: new Date().toISOString()
        };
        
    } catch (error) {
        console.error('VidKing scraping error:', error);
        
        // Force close browser with timeout
        if (browser) {
            try {
                await Promise.race([
                    browser.close(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Browser close timeout')), 5000))
                ]);
            } catch (closeError) {
                console.error('Browser close error:', closeError.message);
                // Force kill browser process if close fails
                try {
                    const pages = await browser.pages();
                    await Promise.all(pages.map(page => page.close()));
                } catch (e) {
                    console.error('Force page close failed:', e.message);
                }
            }
        }
        
        return {
            success: false,
            error: error.message,
            url: url,
            timestamp: new Date().toISOString()
        };
    }
}

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'OK', service: 'VidKing Scraper', timestamp: new Date().toISOString() });
});

// Root endpoint
app.get('/', (req, res) => {
    res.json({ 
        service: 'VidKing Scraper API',
        version: '1.0.0',
        endpoints: [
            'GET /embed/movie/{tmdbId}',
            'GET /embed/tv/{tmdbId}/{season}/{episode}',
            'GET /health'
        ],
        examples: [
            '/embed/movie/550 (Fight Club)',
            '/embed/movie/155 (The Dark Knight)',
            '/embed/tv/1396/1/1 (Breaking Bad S1E1)'
        ]
    });
});

app.listen(PORT, () => {
    console.log(`🚀 VidKing Scraper running on http://localhost:${PORT}`);
    console.log(`📋 Available endpoints:`);
    console.log(`   GET /embed/movie/{tmdbId}`);
    console.log(`   GET /embed/tv/{tmdbId}/{season}/{episode}`);
    console.log(`   GET /health`);
    console.log(`\n🎬 Example URLs:`);
    console.log(`   http://localhost:${PORT}/embed/movie/550`);
    console.log(`   http://localhost:${PORT}/embed/tv/1396/1/1`);
});
