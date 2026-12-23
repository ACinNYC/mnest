#!/bin/sh
# Test, copy to ghorman, restart. The nest itself (/opt/mnest/data) is never touched.
set -e
cd "$(dirname "$0")/.."
node --test test/ >/dev/null || { echo "tests failed"; exit 1; }
rsync -a --delete app/ ghorman:/opt/mnest/app/
rsync -a docker-compose.yml deploy ghorman:/opt/mnest/
ssh ghorman 'cd /opt/mnest && docker compose -p mnest up -d --force-recreate'
for i in 1 2 3 4 5 6 7 8 9 10; do sleep 2; curl -fs https://mnest.live/healthz && echo && exit 0; done
echo "not answering at https://mnest.live/healthz"; exit 1
