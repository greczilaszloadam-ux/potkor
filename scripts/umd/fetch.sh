#!/bin/sh
# Downloads the public course data used by build.mjs. Usage: sh scripts/umd/fetch.sh <raw dir>
set -eu
cd "$1"
api=https://api.umd.io/v1/courses
for c in ENES100 ENES102 MATH140 MATH141 CHEM135 PHYS161 ENME272 ENES221 ENME202 MATH241 PHYS260 PHYS261 ENES220 ENES232 \
  MATH246 PHYS270 PHYS271 ENME331 ENME350 ENME382 ENME392 ENME332 ENME400 ENME351 ENME361 ENME371 ENME472 ENME462; do
  curl -sS "$api/$c?semester=202701" -o "info-$c.json"
  curl -sS "$api/$c/sections?semester=202701" -o "202701-$c.json"
  curl -sS "$api/$c/sections?semester=202608" -o "202608-$c.json"
  sleep 0.2
done
