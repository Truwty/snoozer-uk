# Seasonal Worlds — visual asset credits

The live seasonal themes use externally hosted photographs. Unsplash assets are used under the Unsplash License; the Thanksgiving photograph is from Pexels and is free to use under the Pexels License. The photographs are event artwork, not user-uploaded profile media.

| Event | Photograph / creator | Source and licence |
| --- | --- | --- |
| Christmas | Decorated Christmas tree at night — Winston Chen | [Unsplash](https://unsplash.com/photos/decorated-christmas-tree-with-lights-at-night-OchdDGpEqrs) · Unsplash License |
| New Year | Gold fireworks in the night sky — Portia Weiss | [Unsplash](https://unsplash.com/photos/fireworks-explode-in-the-dark-night-sky-pFKwsFv4cM8) · Unsplash License |
| Valentine’s | Candle beside red roses — Emily Irene Photo Co. | [Unsplash](https://unsplash.com/photos/a-lit-candle-beside-a-bouquet-of-red-roses-exgKAjOQ_MA) · Unsplash License |
| Halloween | Carved pumpkins glowing at night — Emanuel Haas | [Unsplash](https://unsplash.com/photos/several-carved-pumpkins-glowing-at-night-0u9_deQ2q-M) · Unsplash License |
| Thanksgiving | Pumpkins and candlelit dinner table — cottonbro studio | [Pexels](https://www.pexels.com/photo/pumpkins-and-lighted-candles-on-dinner-table-6554674/) · Pexels License |
| Snoozer Anniversary | Gold and silver stars — Kelly Sikkema | [Unsplash](https://unsplash.com/photos/a-pile-of-gold-and-silver-stars-on-a-green-surface-BqsY4O781sY) · Unsplash License |

The same event artwork appears in the site-wide seasonal banner, the atmospheric page background, and the matching /events archive card. A dark readability layer keeps the page content legible over each photograph.

## Runtime behaviour

- The existing London-time event resolver and Owner date overrides still control which scene is active.
- The banner is rendered only for the seasonal Snoozer site host, not on creator-owned custom domains.
- Reduced-motion preferences continue to disable decorative animation.
- Images are loaded from their approved image CDNs. If an image host is temporarily unavailable, the underlying theme colours and text remain visible.
