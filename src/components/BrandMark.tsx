/**
 * Text placeholder for the OG LAB logo until its SVG arrives, on the top bar and on the login
 * panel. The logo is never cropped from the mockup PNG, and no separate "OG Lab" title is
 * added (§3 item 12).
 */
export function BrandMark() {
  return (
    <span className="flex min-h-14 items-center font-heading text-2xl leading-none font-bold tracking-tight text-og-gold">
      OG LAB
    </span>
  );
}
