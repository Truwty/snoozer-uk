import Link from "next/link";
import { AchievementBadgeGlyph } from "@/components/achievement-badges";
import { getSeasonalCosmeticArchive } from "@/lib/seasonal-collectibles";
import { getLondonDateKey } from "@/lib/seasonal-calendar";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Seasonal Collections · Snoozer",
  description: "Browse Snoozer's seasonal cosmetic collections and archived releases.",
};

const events = [
  { id:"new-year",name:"New Year's",description:"A midnight celebration in champagne gold and silver." },
  { id:"valentines",name:"Valentine's",description:"Rose, velvet and soft romantic colour." },
  { id:"halloween",name:"Halloween",description:"A gothic world of moonlight, fog and spectral effects." },
  { id:"thanksgiving",name:"Thanksgiving",description:"Warm autumn colours, copper and amber." },
  { id:"anniversary",name:"Snoozer Anniversary",description:"Snoozer's own annual celebration in gold and purple." },
  { id:"christmas",name:"Christmas",description:"Evergreen, winter light and festive gold." },
] as const;

export default async function SeasonalCollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const params = await searchParams;
  const nowYear = Number(getLondonDateKey().slice(0,4));
  const requestedYear = Number(params.year ?? nowYear);
  const year = Number.isInteger(requestedYear) ? Math.min(2100,Math.max(2026,requestedYear)) : nowYear;
  const items = await getSeasonalCosmeticArchive(year,year);

  return <main className="shell seasonal-collections-page">
    <header className="seasonal-events-hero">
      <p className="eyebrow">SNOOZER / COLLECTION ARCHIVE</p>
      <h1>Seasonal collections</h1>
      <p>Every annual drop has a permanent record. Past collections remain visible here after their event storefronts close. Ownership and availability are separate from the archive.</p>
      <div className="seasonal-archive-years" aria-label="Collection release year">
        {[2026,2027,2028,2029,2030].map((value)=><Link key={value} href={"/collections?year="+value} aria-current={value===year?"page":undefined} className={value===year?"is-active":""}>{value}</Link>)}
      </div>
    </header>
    {items.length===0
      ? <section className="seasonal-archive-empty">
          <h2>No seasonal collection is archived for {year} yet.</h2>
          <p>Released collections will appear here once their catalogue records are published.</p>
          <Link className="button" href="/events">View the seasonal calendar</Link>
        </section>
      : <div className="seasonal-collection-list">
          {events.map(event=>{
            const collection=items.filter(item=>item.eventId===event.id);
            if(!collection.length) return null;
            return <section className="seasonal-collection-section" key={event.id}>
              <header>
                <div><p className="eyebrow">{year} / SEASONAL RELEASE</p><h2>{event.name}</h2><p>{event.description}</p></div>
                <span>{collection.length} collectibles</span>
              </header>
              <div className="seasonal-collection-grid">
                {collection.map(item=><article className="seasonal-archive-card" key={item.slug}>
                  <span className="seasonal-archive-glyph"><AchievementBadgeGlyph iconKey={item.iconKey as never} label={item.name+". "+item.description}/></span>
                  <div><h3>{item.name}</h3><p>{item.description}</p><span className="seasonal-archive-rarity">{item.rarity}</span></div>
                  <small>{item.shopEnabled?"Listed in the shop":"Archive entry · not currently for sale"}</small>
                </article>)}
              </div>
            </section>;
          })}
        </div>}
    <footer className="seasonal-archive-footer">
      <Link className="button" href="/events">Seasonal calendar</Link>
      <Link className="button primary" href="/studio/shop">Open cosmetic shop</Link>
    </footer>
  </main>;
}
