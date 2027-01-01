# NguonC Direct Test for Nuvio Android TV

Standalone Stremio-compatible stream addon. Does not use Nuvio Plugins.

## Local test
`npm start` then open `http://localhost:7001/manifest.json`.

## Deploy
Upload these files to a NEW GitHub repository, create a Render Web Service from that repository (Node runtime; start command `npm start`). Copy the Render HTTPS service URL and add `/manifest.json`.

In Nuvio: Settings > Content & Discovery > Addons > Add addon > paste HTTPS manifest URL.

## Limitations
- Experimental: no live NguonC stream playback verified.
- StreamC embed parsing handles only direct m3u8 in HTML and data-obf/sUb. Other player scripts may need a server-side extractor.
- The addon does not proxy HLS playlists or segments. A valid link can still fail with 403 due to Referer/Origin or expiring tokens.
- No catalogs; streams are searched from existing IMDb titles in Nuvio.
- Use only with media you are authorized to access.
