/**
 * Where each section's news comes from: publisher RSS/Atom feeds. `weight`
 * nudges the ranking toward trusted feeds. A feed that fails is skipped.
 * Section ids are those in lib/sections.ts.
 */
export interface FeedDef {
  name: string;
  url: string;
  weight: number;
}

export const SECTION_FEEDS: Record<string, FeedDef[]> = {
  "machine-intelligence": [
    { name: "TechCrunch AI", url: "https://techcrunch.com/category/artificial-intelligence/feed/", weight: 1.1 },
    { name: "VentureBeat AI", url: "https://venturebeat.com/category/ai/feed/", weight: 1.0 },
    { name: "The Verge AI", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", weight: 1.1 },
    { name: "MIT Technology Review", url: "https://www.technologyreview.com/feed/", weight: 1.2 }
  ],
  "ai-research": [
    { name: "Hugging Face Blog", url: "https://huggingface.co/blog/feed.xml", weight: 1.2 },
    { name: "Google Research", url: "https://research.google/blog/rss/", weight: 1.2 },
    { name: "Google DeepMind", url: "https://deepmind.google/blog/rss.xml", weight: 1.2 },
    { name: "OpenAI News", url: "https://openai.com/news/rss.xml", weight: 1.2 },
    { name: "Microsoft Research", url: "https://www.microsoft.com/en-us/research/feed/", weight: 1.0 },
    { name: "BAIR Blog", url: "https://bair.berkeley.edu/blog/feed.xml", weight: 1.0 },
    { name: "arXiv cs.AI", url: "https://rss.arxiv.org/rss/cs.AI", weight: 0.8 },
    { name: "arXiv cs.LG", url: "https://rss.arxiv.org/rss/cs.LG", weight: 0.8 }
  ],
  "tech-platforms": [
    { name: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index", weight: 1.2 },
    { name: "The Verge", url: "https://www.theverge.com/rss/index.xml", weight: 1.0 },
    { name: "The Register", url: "https://www.theregister.com/headlines.atom", weight: 1.1 },
    { name: "Hacker News", url: "https://hnrss.org/frontpage?points=150", weight: 0.9 }
  ],
  hardware: [
    { name: "Tom's Hardware", url: "https://www.tomshardware.com/feeds/all", weight: 1.1 },
    { name: "Phoronix", url: "https://www.phoronix.com/rss.php", weight: 1.0 },
    { name: "ServeTheHome", url: "https://www.servethehome.com/feed/", weight: 1.0 },
    { name: "Ars Technica Gadgets", url: "https://feeds.arstechnica.com/arstechnica/gadgets", weight: 1.1 }
  ],
  "dev-cloud": [
    { name: "InfoQ", url: "https://feed.infoq.com/", weight: 1.1 },
    { name: "The New Stack", url: "https://thenewstack.io/feed/", weight: 1.0 },
    { name: "AWS News Blog", url: "https://aws.amazon.com/blogs/aws/feed/", weight: 1.0 },
    { name: "Cloudflare Blog", url: "https://blog.cloudflare.com/rss/", weight: 1.0 }
  ],
  "markets-funding": [
    { name: "TechCrunch Startups", url: "https://techcrunch.com/category/startups/feed/", weight: 1.1 },
    { name: "Crunchbase News", url: "https://news.crunchbase.com/feed/", weight: 1.2 },
    { name: "SiliconANGLE", url: "https://siliconangle.com/feed/", weight: 1.0 }
  ],
  "open-source": [
    { name: "LWN.net", url: "https://lwn.net/headlines/rss", weight: 1.2 },
    { name: "GitHub Blog", url: "https://github.blog/feed/", weight: 1.0 },
    { name: "It's FOSS", url: "https://itsfoss.com/feed/", weight: 0.9 },
    { name: "Phoronix", url: "https://www.phoronix.com/rss.php", weight: 0.9 }
  ],
  "security-policy": [
    { name: "BleepingComputer", url: "https://www.bleepingcomputer.com/feed/", weight: 1.2 },
    { name: "Krebs on Security", url: "https://krebsonsecurity.com/feed/", weight: 1.2 },
    { name: "The Hacker News", url: "https://feeds.feedburner.com/TheHackersNews", weight: 1.0 },
    { name: "Dark Reading", url: "https://www.darkreading.com/rss.xml", weight: 1.0 }
  ]
};
