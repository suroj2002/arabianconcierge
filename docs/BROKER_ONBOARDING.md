# Broker Onboarding Guide

1. **Provision Isolated Instance:**
   ```bash
   ./platform/scripts/provision-broker.sh \
     --slug <broker-slug> \
     --brand "<BROKER BRAND>" \
     --niche yacht \
     --market dubai \
     --wa <broker-whatsapp> \
     --modules "booking,chat,voice,crypto" \
     --plan optional \
     --target vercel \
     --domain <custom-domain>
   ```
   Set `INSTANCE_MODE=broker` so the broker's root `/` always displays their storefront directly.
2. **Configure Payment Keys (Flow A):** Add the broker's own Stripe/Ziina keys and USDT TRC20 wallet in Vercel / `/admin` Settings.
3. **Configure Booking Mode:** Set `BOOKING_MODE=instant_booking` (verified direct fleet) or `request_to_book` (external inventory requiring approval), and `BOOKING_BUFFER_MINUTES=30`.
4. **Embed on Existing Website (Optional):** Copy the 1-line `<script src=".../widget.js" ... defer></script>` snippet from `/admin -> Settings`.
5. **Central Updates:** Run `./platform/scripts/update-all-brokers.sh` to push code updates without overwriting broker data or keys.
