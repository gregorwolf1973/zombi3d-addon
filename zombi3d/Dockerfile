ARG BUILD_FROM
FROM $BUILD_FROM

# Node.js 22 aus Alpine 3.22
# hadolint ignore=DL3018
RUN apk add --no-cache nodejs npm

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
    && npm cache clean --force \
    && apk del npm

COPY server/ server/
COPY gemeinsam/ gemeinsam/
COPY client/ client/
COPY config.yaml CREDITS.md ./
COPY run.sh /run.sh
RUN chmod +x /run.sh

CMD ["/run.sh"]
