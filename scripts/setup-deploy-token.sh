#!/bin/sh
# Accept the API token silently and pass it directly to GitHub's encrypted secret
# store. Never print it, put it in shell history, or commit it to this repository.
set -eu
printf 'Cloudflare deployment token (input hidden): ' >&2
stty -echo
trap 'stty echo' EXIT INT TERM
IFS= read -r lacrosse_deploy_token
stty echo
printf '\n' >&2
printf '%s' "$lacrosse_deploy_token" | gh secret set CLOUDFLARE_API_TOKEN --repo owc2/lacrosse-stats
unset lacrosse_deploy_token
gh workflow run deploy.yml --repo owc2/lacrosse-stats --ref main
