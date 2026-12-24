#!/usr/bin/env bash
set -euo pipefail
npm ci && npm test && npm run build
npx cap copy ios
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -archivePath ci/out/LernLotse.xcarchive archive
