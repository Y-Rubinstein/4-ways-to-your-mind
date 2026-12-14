# Browser image for the persona walks.
# Preferred base: mcr.microsoft.com/playwright:v1.66.0-noble (same version as package.json).
# On this network mcr.microsoft.com is blocked (NetFree 418) and the Playwright browser CDN fails TLS,
# so we use Debian's Chromium (plain HTTP mirror) and drive it with Playwright via executablePath.
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-noto-core fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    CHROMIUM_PATH=/usr/bin/chromium

WORKDIR /e2e
