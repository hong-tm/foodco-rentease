# Sourced by the other scripts. All paths and ports for one verification instance.
# launch.sh picks a fresh run dir and free ports unless FOODCO_* already name them,
# and writes them to $RUN/env; every other script needs FOODCO_VERIFY_RUN to find that instance.
ROOT="$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"
SKILL="$ROOT/.agents/skills/verify-foodco"
PG_BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"

free_port() { node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }
as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }

if [ -n "${FOODCO_VERIFY_RUN:-}" ] && [ -f "$FOODCO_VERIFY_RUN/env" ]; then source "$FOODCO_VERIFY_RUN/env"; fi
RUN="${FOODCO_VERIFY_RUN:-}"
EVIDENCE="${FOODCO_VERIFY_EVIDENCE:-}"
PG_PORT="${FOODCO_PG_PORT:-}"
APP_PORT="${FOODCO_APP_PORT:-}"
STRIPE_PORT="${FOODCO_STRIPE_PORT:-}"

# Call after RUN/EVIDENCE/ports are set. Cloudflare's published Turnstile test secret: siteverify
# always passes for the dummy token. Every other third-party value is a placeholder, so Resend,
# OAuth and Sentry calls fail on purpose. Stripe calls go to $STRIPE_PORT on this machine, where only
# a journey that starts fake-stripe.mjs answers.
app_env() {
  BASE_URL="http://localhost:$APP_PORT"
  export FOODCO_VERIFY_RUN="$RUN" FOODCO_VERIFY_EVIDENCE="$EVIDENCE" FOODCO_PG_PORT="$PG_PORT" FOODCO_APP_PORT="$APP_PORT" FOODCO_STRIPE_PORT="$STRIPE_PORT"
  export NODE_ENV=development PORT="$APP_PORT" LOG_LEVEL=info \
    BETTER_AUTH_SECRET=verify-only-secret-0123456789abcdef \
    BETTER_AUTH_URL="$BASE_URL" ALLOWED_ORIGINS="$BASE_URL" \
    GOOGLE_CLIENT_ID=verify GOOGLE_CLIENT_SECRET=verify GITHUB_CLIENT_ID=verify GITHUB_CLIENT_SECRET=verify \
    EMAIL_VERIFICATION_CALLBACK_URL="$BASE_URL/email-verified" \
    RESEND_API=re_verify_placeholder RESEND_FROM_EMAIL=verify@example.com \
    TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA \
    PG_USER=foodco PG_PASSWORD=verify PG_DATABASE=foodco PG_PORT="$PG_PORT" \
    STRIPE_SECRET_KEY=sk_test_placeholder STRIPE_DOMAIN="$BASE_URL" \
    STRIPE_WEBHOOK_SECRET=whsec_placeholder STRIPE_WEBHOOK_ENDPOINT_SECRET=whsec_placeholder \
    STRIPE_API_URL="http://127.0.0.1:$STRIPE_PORT"
  unset SENTRY_DSN SENTRY_DNS  # empty string fails the schema; unset falls back to the default
}

need_run() {
  [ -n "$RUN" ] && [ -f "$RUN/env" ] || { echo "FOODCO_VERIFY_RUN must name a run dir made by launch.sh (source \$RUN/env)" >&2; exit 1; }
  app_env
}
