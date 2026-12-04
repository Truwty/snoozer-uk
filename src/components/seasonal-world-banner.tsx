import Image from "next/image";
import Link from "next/link";
import type { SeasonalEvent } from "@/lib/seasonal-calendar";

type SeasonalScene = {
  title: string;
  eyebrow: string;
  description: string;
  motif: string;
  image: string;
  imageAlt: string;
};

const scenes: Record<SeasonalEvent["id"], SeasonalScene> = {
  "new-year": {
    title: "A new year. A fresh canvas.",
    eyebrow: "The New Year world",
    description: "Gold-lit nights, fireworks and a little room to start something new. Snoozer gets dressed for the countdown.",
    motif: "✦",
    image: "https://images.unsplash.com/photo-1752586907567-2bc9c71cb3aa?auto=format&fit=crop&w=2400&q=82",
    imageAlt: "Golden fireworks opening across a dark night sky.",
  },
  valentines: {
    title: "A little more love in the details.",
    eyebrow: "The Valentine’s world",
    description: "Deep rose tones, candlelight and soft pink details bring a warmer, more romantic atmosphere to Snoozer.",
    motif: "♡",
    image: "https://images.unsplash.com/photo-1766393030924-ac10a03d8853?auto=format&fit=crop&w=2400&q=82",
    imageAlt: "A candle glowing beside a bouquet of deep red roses.",
  },
  halloween: {
    title: "Welcome to the darker side.",
    eyebrow: "The Halloween world",
    description: "Glowing jack-o’-lanterns, midnight shadows and eerie orange light take over the Snoozer atmosphere.",
    motif: "☾",
    image: "https://images.unsplash.com/photo-1761940654784-39278a10d6fb?auto=format&fit=crop&w=2400&q=82",
    imageAlt: "Carved Halloween pumpkins glowing against the night.",
  },
  thanksgiving: {
    title: "A season for slowing down.",
    eyebrow: "The Thanksgiving world",
    description: "Harvest colours, candlelit tables and warm autumn textures give Snoozer a softer seasonal feel.",
    motif: "✧",
    image: "https://images.pexels.com/photos/6554674/pexels-photo-6554674.jpeg?auto=compress&cs=tinysrgb&w=2400",
    imageAlt: "A harvest dinner table decorated with pumpkins and glowing candles.",
  },
  anniversary: {
    title: "Another year. Still building.",
    eyebrow: "The Snoozer anniversary",
    description: "A little gold, a little midnight and a proper celebration of the people who make Snoozer what it is.",
    motif: "✦",
    image: "https://images.unsplash.com/photo-1734014938182-f76684b62fac?auto=format&fit=crop&w=2400&q=82",
    imageAlt: "Gold and silver star confetti scattered across a dark green surface.",
  },
  christmas: {
    title: "Christmas has arrived on Snoozer.",
    eyebrow: "The Christmas world",
    description: "Evergreen nights, glowing tree lights, winter atmosphere and festive details throughout the site. Properly dressed for Christmas.",
    motif: "❄",
    image: "https://images.unsplash.com/photo-1764902727630-414e8d4156b2?auto=format&fit=crop&w=2400&q=82",
    imageAlt: "A decorated Christmas tree shining with lights in a winter city at night.",
  },
};

function formatSeasonDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(date);
}

export function SeasonalWorldBanner({ event }: { event: SeasonalEvent }) {
  const scene = scenes[event.id];
  const dateRange = formatSeasonDate(event.startDate) + " – " + formatSeasonDate(event.endDate);

  return (
    <section className="seasonal-world-banner" data-event={event.id} aria-labelledby="seasonal-world-heading">
      <Image
        className="seasonal-world-banner__image"
        src={scene.image}
        alt={scene.imageAlt}
        width={2400}
        height={900}
        unoptimized
        priority
      />
      <div className="seasonal-world-banner__content">
        <p className="seasonal-world-banner__eyebrow">
          <span className="seasonal-world-banner__motif" aria-hidden="true">{scene.motif}</span>
          {scene.eyebrow}
        </p>
        <p className="seasonal-world-banner__title" id="seasonal-world-heading">{scene.title}</p>
        <p className="seasonal-world-banner__description">{scene.description}</p>
        <div className="seasonal-world-banner__footer">
          <span className="seasonal-world-banner__dates">{dateRange} · London time</span>
          <Link className="seasonal-world-banner__link" href="/events">
            Explore seasonal events <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
    </section>
  );
}