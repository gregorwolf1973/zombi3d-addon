#!/bin/sh
set -e
export ZOMBI3D_OPTIONS=/data/options.json
export ZOMBI3D_EINSTELLUNGEN=/data/einstellungen.json
export ASSET_DIR=/share/zombi3d
export PORT=2567
export NODE_ENV=production
cd /app
exec node --disable-warning=ExperimentalWarning server/index.mjs
