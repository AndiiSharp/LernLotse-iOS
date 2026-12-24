#!/usr/bin/env bash
set -euo pipefail
mkdir -p ci/out
npm run build
npx cap copy ios
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator -derivedDataPath ci/out/DerivedData CODE_SIGNING_ALLOWED=NO build
echo "LernLotse iOS Simulator build succeeded."
