import {
  Page, Section, Grid, Text, Select, Segmented, Toggle, Table, Callout, BulletList, NumberedList, LinkCards, TableOfContents,
  useState, useGrokTheme,
} from "grok/canvas";
import type { CSSProperties } from "grok/canvas";

type Level = "low" | "mid" | "high";
type MediaType = "Independent" | "Mainstream / Corporate";

type LevelStyle = { color: string; bg: string; border: string };

const LEVEL_STYLE: Record<Level, LevelStyle> = {
  low: { color: "#16a34a", bg: "rgba(22, 163, 74, 0.12)", border: "rgba(22, 163, 74, 0.45)" },
  mid: { color: "#d97706", bg: "rgba(217, 119, 6, 0.12)", border: "rgba(217, 119, 6, 0.45)" },
  high: { color: "#dc2626", bg: "rgba(220, 38, 38, 0.12)", border: "rgba(220, 38, 38, 0.45)" },
};

const MEDIA_STYLE: Record<MediaType, { color: string; bg: string; border: string; short: string }> = {
  "Independent": { color: "#06b6d4", bg: "rgba(6, 182, 212, 0.16)", border: "rgba(6, 182, 212, 0.6)", short: "Independent" },
  "Mainstream / Corporate": { color: "#8b5cf6", bg: "rgba(139, 92, 246, 0.16)", border: "rgba(139, 92, 246, 0.6)", short: "Mainstream" },
};

const TRANSPARENCY_DESC: Record<Level, string> = {
  low: "Where the money comes from is visible: direct viewer subscriptions or memberships, or ownership by a publicly traded company with public disclosures.",
  mid: "Funding is only partly visible: private investors or venture backers, undisclosed sponsor terms, or licensing deals whose terms are not public.",
  high: "Outside funding was hidden and became known only through legal filings or investigations.",
};

const INFLUENCE_DESC: Record<Level, string> = {
  low: "Direct audience-funded, with no corporate parent and no documented funder-driven conflict.",
  mid: "Salaried by a corporate network parent, backed by major private investors, or facing disputed sponsor scrutiny.",
  high: "A verified indictment or legal filing ties covert outside funding directly to show content.",
};

type FundingReceipt = {
  label: string;
  detail: string;
  url: string;
  outlet: string;
};

type ShowLink = {
  label: string;
  url: string;
};

type FundingProfile = {
  photoUrl: string;
  initials: string;
  mediaType: MediaType;
  transparency: Level;
  transparencyLabel: string;
  influence: Level;
  influenceLabel: string;
  parentOrModel: string;
  bio: string;
  links: ShowLink[];
  fundingSummary: string;
  receipts: FundingReceipt[];
};

const FUNDING_PROFILES: Record<string, FundingProfile> = {
  pool: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Tim_Pool_%2853425474894%29_%28cropped%29.jpg/330px-Tim_Pool_%2853425474894%29_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "TP",
    mediaType: "Independent",
    transparency: "high",
    transparencyLabel: "Undisclosed Funding",
    influence: "high",
    influenceLabel: "Documented Conflict",
    parentOrModel: "Timcast LLC (Subscriptions + Licensing)",
    bio: "Independent journalist and podcaster who hosts Timcast IRL and The Culture War Podcast after early livestream reporting at Vice and Fusion.",
    links: [{ label: "Timcast IRL (YouTube)", url: "https://www.youtube.com/@TimcastIRL" }],
    fundingSummary: "Operates Timcast LLC via paid memberships and YouTube revenue, but licensed his Culture War show to Tenet Media in a deal later detailed in a federal indictment.",
    receipts: [
      {
        label: "Sept 2024 DOJ Indictment (Tenet Media)",
        detail: "DOJ charged two RT employees with covertly funneling nearly $10M through Tenet Media to fund U.S. online shows; Pool's podcast was licensed under the deal (DOJ noted hosts were told funding came from a private European investor, and Pool stated he was deceived and kept editorial control).",
        url: "https://www.justice.gov/archives/opa/pr/two-rt-employees-indicted-covertly-funding-and-directing-us-company-published-thousands-videos",
        outlet: "U.S. Dept. of Justice",
      },
      {
        label: "Reporting on Tenet Media payments",
        detail: "CNN detailed how Tenet Media paid top contracted creators roughly $100,000 per episode to publish videos distributed on Tenet's channels.",
        url: "https://www.cnn.com/2024/09/04/politics/doj-alleges-russia-funded-company-linked-social-media-stars",
        outlet: "CNN",
      },
    ],
  },
  pbd: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/Patrick_Bet-David_%2854234423976%29_%28cropped%29.jpg/330px-Patrick_Bet-David_%2854234423976%29_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "PB",
    mediaType: "Independent",
    transparency: "mid",
    transparencyLabel: "Partially Transparent",
    influence: "mid",
    influenceLabel: "Mixed Influence Risk",
    parentOrModel: "Valuetainment LLC (Sponsors + Media + PHP Agency)",
    bio: "Entrepreneur and host of the PBD Podcast and Valuetainment, known for long-form business, culture, and current-events interviews after founding financial-services firm PHP Agency.",
    links: [{ label: "PBD Podcast (YouTube)", url: "https://www.youtube.com/@PBDPodcast" }],
    fundingSummary: "Privately owned media company funded through paid memberships, live events, merchandise, and major brand sponsorships — alongside his separate financial-services business.",
    receipts: [
      {
        label: "2026 Goliath Ventures sponsor subpoena",
        detail: "A federal court-appointed receiver issued subpoenas to Valuetainment and other recipients of sponsorship payments from Goliath Ventures, an alleged Ponzi scheme; Bet-David has stated he had no knowledge of wrongdoing.",
        url: "https://www.yahoo.com/news/articles/receiver-issues-subpoenas-individuals-charities-235032785.html",
        outlet: "Yahoo News",
      },
    ],
  },
  shapiro: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/28/Ben_Shapiro_December_2025_%28cropped%29.jpg/330px-Ben_Shapiro_December_2025_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "BS",
    mediaType: "Independent",
    transparency: "mid",
    transparencyLabel: "Partially Transparent",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "The Daily Wire (Private Media Co. · Wilks Seed Backing)",
    bio: "Attorney, author, and daily host of The Ben Shapiro Show; co-founder and editor emeritus of digital media and streaming company The Daily Wire.",
    links: [{ label: "Ben Shapiro (YouTube)", url: "https://www.youtube.com/@BenShapiro" }],
    fundingSummary: "Privately held digital media network monetized through paid subscriptions, advertising, and consumer brands, launched with multi-million-dollar private seed backing.",
    receipts: [
      {
        label: "Initial investor backing (Farris & Dan Wilks)",
        detail: "Public reporting documents that oil-and-gas billionaires Farris and Dan Wilks provided roughly $4.7M in initial seed funding to launch The Daily Wire.",
        url: "https://en.wikipedia.org/wiki/Dan_and_Farris_Wilks",
        outlet: "Wikipedia",
      },
    ],
  },
  tyt: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Cenk_Uygur_%2854233799117%29_%28cropped%29.jpg/330px-Cenk_Uygur_%2854233799117%29_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "CU",
    mediaType: "Independent",
    transparency: "mid",
    transparencyLabel: "Partially Transparent",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "TYT Network (VC-Backed + Memberships + Sponsors)",
    bio: "Attorney, commentator, and co-creator of The Young Turks, which he has hosted since 2002 and which airs daily on YouTube and other streaming platforms.",
    links: [{ label: "The Young Turks (YouTube)", url: "https://www.youtube.com/@TheYoungTurks" }],
    fundingSummary: "Combines viewer memberships, YouTube ad revenue, and commercial sponsorships with institutional venture capital raised to scale the network.",
    receipts: [
      {
        label: "$20M venture round led by WndrCo",
        detail: "In 2017, TYT Network raised $20M in venture funding led by Jeffrey Katzenberg's WndrCo alongside 3L Capital, Greycroft, and e.ventures.",
        url: "https://www.thewrap.com/jeffrey-katzenbergs-wndrco-helps-the-young-turks-raise-20-million-in-funding/",
        outlet: "TheWrap",
      },
    ],
  },
  cenk: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Cenk_Uygur_%2854233799117%29_%28cropped%29.jpg/330px-Cenk_Uygur_%2854233799117%29_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "TY",
    mediaType: "Independent",
    transparency: "mid",
    transparencyLabel: "Partially Transparent",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "TYT Network (VC-Backed + Memberships + Sponsors)",
    bio: "Long-running online news and commentary show co-hosted by founder Cenk Uygur and Ana Kasparian, broadcasting daily across YouTube and streaming platforms.",
    links: [{ label: "The Young Turks (YouTube)", url: "https://www.youtube.com/@TheYoungTurks" }],
    fundingSummary: "Combines viewer memberships, YouTube ad revenue, and commercial sponsorships with institutional venture capital raised to scale the network.",
    receipts: [
      {
        label: "$20M venture round led by WndrCo",
        detail: "In 2017, TYT Network raised $20M in venture funding led by Jeffrey Katzenberg's WndrCo alongside 3L Capital, Greycroft, and e.ventures.",
        url: "https://www.thewrap.com/jeffrey-katzenbergs-wndrco-helps-the-young-turks-raise-20-million-in-funding/",
        outlet: "TheWrap",
      },
    ],
  },
  ana: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b9/Ana_Kasparian_on_the_centre_Stage_at_Collision_2017_in_New_Orleans%2C_Louisiana_%283x4_cropped%29.jpg/330px-Ana_Kasparian_on_the_centre_Stage_at_Collision_2017_in_New_Orleans%2C_Louisiana_%283x4_cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "AK",
    mediaType: "Independent",
    transparency: "mid",
    transparencyLabel: "Partially Transparent",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "TYT Network (VC-Backed + Memberships + Sponsors)",
    bio: "Co-host and executive producer of The Young Turks, which she joined in 2007; she also hosts TYT programs including The Point.",
    links: [{ label: "The Young Turks (YouTube)", url: "https://www.youtube.com/@TheYoungTurks" }],
    fundingSummary: "Combines viewer memberships, YouTube ad revenue, and commercial sponsorships with institutional venture capital raised to scale the network.",
    receipts: [
      {
        label: "$20M venture round led by WndrCo",
        detail: "In 2017, TYT Network raised $20M in venture funding led by Jeffrey Katzenberg's WndrCo alongside 3L Capital, Greycroft, and e.ventures.",
        url: "https://www.thewrap.com/jeffrey-katzenbergs-wndrco-helps-the-young-turks-raise-20-million-in-funding/",
        outlet: "TheWrap",
      },
    ],
  },
  maher: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/BillMaherSept10.jpg/330px-BillMaherSept10.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "BM",
    mediaType: "Mainstream / Corporate",
    transparency: "low",
    transparencyLabel: "Publicly Owned",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "HBO · Warner Bros. Discovery (+ Club Random)",
    bio: "Comedian and television host of HBO's weekly panel show Real Time with Bill Maher since 2003, plus the independent Club Random interview podcast.",
    links: [{ label: "Real Time (YouTube)", url: "https://www.youtube.com/@RealTime" }],
    fundingSummary: "Salaried under a multi-year television contract with HBO (owned by publicly traded Warner Bros. Discovery), supplemented by independent podcasting and stand-up touring.",
    receipts: [
      {
        label: "Parent company: Warner Bros. Discovery",
        detail: "HBO is a flagship subscription network of Warner Bros. Discovery, a publicly traded media conglomerate funded by subscriber fees and corporate licensing.",
        url: "https://en.wikipedia.org/wiki/Warner_Bros._Discovery",
        outlet: "Wikipedia",
      },
    ],
  },
  tapper: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b5/JakeTapper-byPhilipRomano.jpg/330px-JakeTapper-byPhilipRomano.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "JT",
    mediaType: "Mainstream / Corporate",
    transparency: "low",
    transparencyLabel: "Publicly Owned",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "CNN · Warner Bros. Discovery",
    bio: "Chief Washington Correspondent for CNN and anchor of The Lead with Jake Tapper and State of the Union; former ABC News White House correspondent and author.",
    links: [
      { label: "CNN Profile", url: "https://www.cnn.com/profiles/jake-tapper-profile" },
      { label: "CNN (YouTube)", url: "https://www.youtube.com/@CNN" },
    ],
    fundingSummary: "Salaried network anchor employed by CNN, whose parent Warner Bros. Discovery relies on cable carriage fees and national corporate advertising.",
    receipts: [
      {
        label: "Parent company: Warner Bros. Discovery",
        detail: "CNN operates inside Warner Bros. Discovery's Global Linear Networks division, funded by distributor carriage agreements and national advertisers.",
        url: "https://en.wikipedia.org/wiki/Warner_Bros._Discovery",
        outlet: "Wikipedia",
      },
    ],
  },
  collins: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Kaitlan_Collins_at_Tribeca_Film_Festival_2026-3_%28cropped%29.jpg/330px-Kaitlan_Collins_at_Tribeca_Film_Festival_2026-3_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "KC",
    mediaType: "Mainstream / Corporate",
    transparency: "low",
    transparencyLabel: "Publicly Owned",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "CNN · Warner Bros. Discovery",
    bio: "CNN's Chief White House Correspondent and primetime anchor of The Source with Kaitlan Collins, focusing on live breaking-news reporting and political interviews.",
    links: [
      { label: "CNN Profile", url: "https://www.cnn.com/profiles/kaitlan-collins" },
      { label: "CNN (YouTube)", url: "https://www.youtube.com/@CNN" },
    ],
    fundingSummary: "Salaried network anchor employed by CNN under publicly traded parent Warner Bros. Discovery, funded via cable carriage fees and corporate ad sales.",
    receipts: [
      {
        label: "Parent company: Warner Bros. Discovery",
        detail: "CNN is wholly owned by Warner Bros. Discovery; anchors do not disclose individual ad-revenue splits and operate under corporate newsroom management.",
        url: "https://en.wikipedia.org/wiki/Warner_Bros._Discovery",
        outlet: "Wikipedia",
      },
    ],
  },
  joe: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Joe_Scarborough_%28NBC_News%29.jpg/330px-Joe_Scarborough_%28NBC_News%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "JS",
    mediaType: "Mainstream / Corporate",
    transparency: "low",
    transparencyLabel: "Publicly Owned",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "MS NOW (formerly MSNBC) · Versant",
    bio: "Co-host of weekday morning news and commentary program Morning Joe since 2007; previously served three terms in the U.S. House of Representatives from Florida (1995–2001).",
    links: [
      { label: "Morning Joe (MS NOW)", url: "https://www.ms.now/morning-joe" },
      { label: "MS NOW (YouTube)", url: "https://www.youtube.com/@MSNOW" },
    ],
    fundingSummary: "Salaried cable television host on MS NOW (formerly MSNBC), spun off from Comcast into publicly traded cable-network parent Versant.",
    receipts: [
      {
        label: "Parent company: Versant (Comcast spin-off)",
        detail: "Comcast spun off MSNBC — rebranded MS NOW — into publicly traded Versant Media Group, funded by cable carriage fees and national advertisers.",
        url: "https://en.wikipedia.org/wiki/Versant",
        outlet: "Wikipedia",
      },
    ],
  },
  tarlov: {
    photoUrl: "https://static.foxnews.com/foxnews.com/content/uploads/2021/01/Jessica-Tarlov-headshot.jpg",
    initials: "JT",
    mediaType: "Mainstream / Corporate",
    transparency: "low",
    transparencyLabel: "Publicly Owned",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "Fox News · Fox Corporation (+ Raging Moderates)",
    bio: "Alternating co-host on Fox News Channel's The Five and co-host of the Raging Moderates podcast; previously worked as a public-opinion strategist and pollster.",
    links: [
      { label: "The Five (Fox News)", url: "https://www.foxnews.com/shows/the-five" },
      { label: "Fox News (YouTube)", url: "https://www.youtube.com/@FoxNews" },
    ],
    fundingSummary: "Salaried contributor and co-host under publicly traded Fox Corporation, funded by cable affiliate fees and national television advertising.",
    receipts: [
      {
        label: "Parent company: Fox Corporation",
        detail: "Fox News Channel is owned by Fox Corporation, a publicly traded media company with Murdoch family voting control.",
        url: "https://en.wikipedia.org/wiki/Fox_Corporation",
        outlet: "Wikipedia",
      },
    ],
  },
  watters: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Jesse_Watters_%2851774148529%29_%28cropped%29.jpg/330px-Jesse_Watters_%2851774148529%29_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "JW",
    mediaType: "Mainstream / Corporate",
    transparency: "low",
    transparencyLabel: "Publicly Owned",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "Fox News · Fox Corporation",
    bio: "Primetime host of Jesse Watters Primetime and co-host of The Five on Fox News Channel, where he began his television career as a production assistant in 2002.",
    links: [
      { label: "Jesse Watters Primetime", url: "https://www.foxnews.com/shows/jesse-watters-primetime" },
      { label: "The Five (Fox News)", url: "https://www.foxnews.com/shows/the-five" },
    ],
    fundingSummary: "Salaried primetime cable host employed by Fox News Media under publicly traded parent Fox Corporation.",
    receipts: [
      {
        label: "Parent company: Fox Corporation",
        detail: "Fox News primetime programming is funded by subscriber affiliate fees and national brand advertising under Fox Corporation.",
        url: "https://en.wikipedia.org/wiki/Fox_Corporation",
        outlet: "Wikipedia",
      },
    ],
  },
  gutfeld: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/Greg_Gutfeld_%2855022288988%29_%28cropped%29.jpg/330px-Greg_Gutfeld_%2855022288988%29_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "GG",
    mediaType: "Mainstream / Corporate",
    transparency: "low",
    transparencyLabel: "Publicly Owned",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "Fox News · Fox Corporation",
    bio: "Television host, humorist, and author who anchors late-night show Gutfeld! and co-hosts The Five on Fox News; former magazine editor at Men's Health and Maxim UK.",
    links: [
      { label: "Gutfeld! (Fox News)", url: "https://www.foxnews.com/shows/gutfeld" },
      { label: "The Five (Fox News)", url: "https://www.foxnews.com/shows/the-five" },
    ],
    fundingSummary: "Salaried network host employed by Fox News Media under publicly traded parent Fox Corporation, alongside book publishing.",
    receipts: [
      {
        label: "Parent company: Fox Corporation",
        detail: "Owned and distributed by Fox Corporation, which generates revenue through cable affiliate fees and national television advertisers.",
        url: "https://en.wikipedia.org/wiki/Fox_Corporation",
        outlet: "Wikipedia",
      },
    ],
  },
  perino: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b5/Dana_Perino_Official_Portrait.jpg/330px-Dana_Perino_Official_Portrait.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "DP",
    mediaType: "Mainstream / Corporate",
    transparency: "low",
    transparencyLabel: "Publicly Owned",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "Fox News · Fox Corporation",
    bio: "Co-anchor of America's Newsroom and co-host of The Five on Fox News Channel; previously served as White House Press Secretary from 2007 to 2009.",
    links: [
      { label: "America's Newsroom", url: "https://www.foxnews.com/shows/americas-newsroom" },
      { label: "The Five (Fox News)", url: "https://www.foxnews.com/shows/the-five" },
    ],
    fundingSummary: "Salaried co-anchor and panel host employed by Fox News Media under publicly traded parent Fox Corporation.",
    receipts: [
      {
        label: "Parent company: Fox Corporation",
        detail: "Fox News Channel operates as part of Fox Corporation, funded by cable carriage fees and corporate advertising.",
        url: "https://en.wikipedia.org/wiki/Fox_Corporation",
        outlet: "Wikipedia",
      },
    ],
  },
  ford: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Harold_Ford%2C_Congressional_photo_portrait_%281%29.jpg/330px-Harold_Ford%2C_Congressional_photo_portrait_%281%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "HF",
    mediaType: "Mainstream / Corporate",
    transparency: "low",
    transparencyLabel: "Publicly Owned",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "Fox News · Fox Corp. (+ PNC Bank Executive)",
    bio: "Alternating co-host on Fox News Channel's The Five and Regional President at PNC Bank; represented Tennessee's 9th congressional district in the U.S. House (1997–2007).",
    links: [
      { label: "The Five (Fox News)", url: "https://www.foxnews.com/shows/the-five" },
      { label: "Fox News (YouTube)", url: "https://www.youtube.com/@FoxNews" },
    ],
    fundingSummary: "Dual corporate employment: salaried Fox News contributor under Fox Corporation while also serving as a senior banking executive (PNC Financial Services).",
    receipts: [
      {
        label: "Parent company: Fox Corporation",
        detail: "Paid television co-host under publicly traded Fox Corporation, alongside an active executive role in commercial banking.",
        url: "https://en.wikipedia.org/wiki/Fox_Corporation",
        outlet: "Wikipedia",
      },
    ],
  },
  compagno: {
    photoUrl: "https://static.foxnews.com/foxnews.com/content/uploads/2024/09/Compagno_Emily_OFFICIAL-scaled.jpg",
    initials: "EC",
    mediaType: "Mainstream / Corporate",
    transparency: "low",
    transparencyLabel: "Publicly Owned",
    influence: "mid",
    influenceLabel: "Corporate / Backer Ties",
    parentOrModel: "Fox News · Fox Corporation",
    bio: "Attorney and former federal legal analyst who became a full-time co-host of Fox News Channel's The Five in September 2026 after co-hosting Outnumbered and hosting The Fox True Crime Podcast.",
    links: [
      { label: "The Five (Fox News)", url: "https://www.foxnews.com/shows/the-five" },
      { label: "Fox News Press Bio", url: "https://www.foxnews.com/press/2026/08/emily-compagno-named-co-host-of-fox-news-channels-the-five" },
    ],
    fundingSummary: "Salaried television host and podcaster employed by Fox News Media under publicly traded parent Fox Corporation.",
    receipts: [
      {
        label: "Parent company: Fox Corporation",
        detail: "Named full-time co-host of The Five in August 2026 under Fox News Media, wholly owned by publicly traded Fox Corporation.",
        url: "https://www.foxnews.com/press/2026/08/emily-compagno-named-co-host-of-fox-news-channels-the-five",
        outlet: "Fox News Media",
      },
    ],
  },
  hasan: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/HasanStLouis-20260501-234558761_%28cropped%29.jpg/330px-HasanStLouis-20260501-234558761_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "HP",
    mediaType: "Independent",
    transparency: "low",
    transparencyLabel: "Clean & Transparent",
    influence: "low",
    influenceLabel: "No Documented Conflict",
    parentOrModel: "Direct Audience-Funded (Twitch Subs + YouTube)",
    bio: "Independent livestreamer and commentator who broadcasts daily news, current events, and gaming streams under the handle HasanAbi on Twitch and YouTube.",
    links: [{ label: "HasanAbi (YouTube)", url: "https://www.youtube.com/@HasanAbi" }],
    fundingSummary: "Primarily funded directly by paid viewer subscriptions on Twitch, YouTube revenue, and merchandise, with no corporate broadcast parent or documented funder-driven stance conflict.",
    receipts: [
      {
        label: "Direct viewer-subscription model",
        detail: "Operates independently on Twitch and YouTube where revenue is driven by recurring individual viewer subscriptions rather than corporate network ownership or private political investors.",
        url: "https://www.youtube.com/@HasanAbi",
        outlet: "YouTube",
      },
    ],
  },
  seder: {
    photoUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Sam_Seder%2C_2025_%28cropped%29.jpg/330px-Sam_Seder%2C_2025_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    initials: "SS",
    mediaType: "Independent",
    transparency: "low",
    transparencyLabel: "Clean & Transparent",
    influence: "low",
    influenceLabel: "No Documented Conflict",
    parentOrModel: "Direct Audience-Funded (Memberships + Patreon)",
    bio: "Actor, broadcaster, and host of The Majority Report with Sam Seder, a daily independent news and call-in commentary program launched in 2004.",
    links: [
      { label: "The Majority Report (YouTube)", url: "https://www.youtube.com/@TheMajorityReport" },
      { label: "Patreon", url: "https://www.patreon.com/MajorityReport" },
    ],
    fundingSummary: "Independently owned daily show funded primarily by direct listener memberships (MajorityReport.fm and Patreon), YouTube revenue, and disclosed podcast sponsors.",
    receipts: [
      {
        label: "Listener-funded Patreon & memberships",
        detail: "Discloses direct audience membership funding via Patreon and MajorityReport.fm with no corporate broadcast parent or venture-capital ownership.",
        url: "https://www.patreon.com/MajorityReport",
        outlet: "Patreon",
      },
    ],
  },
  emma: {
    photoUrl: "",
    initials: "EV",
    mediaType: "Independent",
    transparency: "low",
    transparencyLabel: "Clean & Transparent",
    influence: "low",
    influenceLabel: "No Documented Conflict",
    parentOrModel: "Direct Audience-Funded (Memberships + Patreon)",
    bio: "Co-host of The Majority Report with Sam Seder since 2020; previously worked as a reporter and producer for The Young Turks.",
    links: [
      { label: "The Majority Report (YouTube)", url: "https://www.youtube.com/@TheMajorityReport" },
      { label: "Patreon", url: "https://www.patreon.com/MajorityReport" },
    ],
    fundingSummary: "Independently owned daily show funded primarily by direct listener memberships (MajorityReport.fm and Patreon), YouTube revenue, and disclosed podcast sponsors.",
    receipts: [
      {
        label: "Listener-funded Patreon & memberships",
        detail: "Discloses direct audience membership funding via Patreon and MajorityReport.fm with no corporate broadcast parent or venture-capital ownership.",
        url: "https://www.patreon.com/MajorityReport",
        outlet: "Patreon",
      },
    ],
  },
};

const LEVEL_ORDER: Record<Level, number> = { high: 0, mid: 1, low: 2 };

type PillarId = "economic" | "healthcare" | "climate" | "criminal" | "immigration" | "foreign" | "education" | "freedom" | "guns" | "housing" | "tech" | "voting";

const PILLARS: { id: PillarId; name: string; short: string; low: string; high: string }[] = [
  { id: "economic", name: "Economic Policy", short: "Economic", low: "Market-led recovery", high: "Public investment" },
  { id: "healthcare", name: "Healthcare", short: "Healthcare", low: "Markets and community care", high: "Universal public coverage" },
  { id: "climate", name: "Climate & Energy", short: "Climate", low: "Jobs and energy supply", high: "Clean-energy transition" },
  { id: "criminal", name: "Criminal Justice", short: "Justice", low: "Consistent consequences", high: "Treatment and reform" },
  { id: "immigration", name: "Immigration", short: "Immigration", low: "Enforcement first", high: "Legal status and belonging" },
  { id: "foreign", name: "Foreign Policy", short: "Foreign", low: "Act only if directly at risk", high: "Diplomacy over force" },
  { id: "education", name: "Education", short: "Education", low: "Choice and local control", high: "Equal public funding" },
  { id: "freedom", name: "Personal Freedom", short: "Freedom", low: "Community standards", high: "Personal choice" },
  { id: "guns", name: "Gun Policy", short: "Guns", low: "Protect existing ownership", high: "Restrict weapons for safety" },
  { id: "housing", name: "Housing & Urban", short: "Housing", low: "Build through the market", high: "Public housing investment" },
  { id: "tech", name: "Tech & Privacy", short: "Tech", low: "Market pressure and user choice", high: "Strong privacy rules" },
  { id: "voting", name: "Electoral Rights", short: "Electoral", low: "Integrity checks first", high: "Expand access and participation" },
];

const SHORT: Record<PillarId, Record<string, string>> = {
  economic: { a: "Clustered with market-led, local recovery", b: "Leaned toward markets and community support", c: "Balanced markets with a public bridge", d: "Leaned toward public support for workers", e: "Clustered with public investment in workers" },
  healthcare: { a: "Clustered with markets and community care", b: "Leaned toward private coverage and competition", c: "Balanced private plans with a public backup", d: "Leaned toward a public option and broader coverage", e: "Clustered with universal public coverage" },
  climate: { a: "Clustered with jobs and energy supply", b: "Leaned toward jobs, with some local control", c: "Balanced jobs with environmental standards", d: "Leaned toward a clean-energy transition", e: "Clustered with urgent climate protection" },
  criminal: { a: "Clustered with consistent consequences", b: "Leaned toward deterrence and accountability", c: "Balanced accountability with discretion", d: "Leaned toward treatment and second chances", e: "Clustered with treatment and system reform" },
  immigration: { a: "Clustered with enforcement and the rule of law", b: "Leaned toward enforcement, then legal pathways", c: "Balanced enforcement with legal pathways", d: "Leaned toward a path to legal status", e: "Clustered with belonging and a path to stay" },
  foreign: { a: "Clustered with acting only if directly at risk", b: "Leaned toward a narrower U.S. role", c: "Balanced allied support with restraint", d: "Leaned toward alliances and diplomacy", e: "Clustered with diplomacy over military force" },
  education: { a: "Clustered with choice and local control", b: "Leaned toward choice and accountability", c: "Balanced local control with raising the floor", d: "Leaned toward equalizing school funding", e: "Clustered with fully funded public education" },
  freedom: { a: "Clustered with community standards and guardrails", b: "Leaned toward local standards", c: "Balanced personal choice with some public limits", d: "Leaned toward personal liberty", e: "Clustered with personal choice over government limits" },
  guns: { a: "Clustered with protecting existing ownership", b: "Leaned toward ownership, with limited new rules", c: "Balanced ownership with targeted safety checks", d: "Leaned toward broader safety restrictions", e: "Clustered with restricting weapons for public safety" },
  housing: { a: "Clustered with building through the market", b: "Leaned toward supply and lighter rules", c: "Balanced market supply with targeted incentives", d: "Leaned toward public investment and tenant support", e: "Clustered with public housing at real scale" },
  tech: { a: "Clustered with market pressure and user choice", b: "Leaned toward lighter rules and competition", c: "Balanced innovation with clear privacy laws", d: "Leaned toward enforceable privacy protections", e: "Clustered with strong rules on data and platform power" },
  voting: { a: "Clustered with integrity checks and civic culture", b: "Leaned toward verification alongside access", c: "Balanced access with election security", d: "Leaned toward removing barriers to voting", e: "Clustered with expanding access and participation" },
};

function band(score: number): string {
  if (score <= 20) return "a";
  if (score <= 40) return "b";
  if (score <= 60) return "c";
  if (score <= 80) return "d";
  return "e";
}
function framing(id: PillarId, score: number | null): string {
  return score == null ? "" : SHORT[id][band(score)];
}

type Source = { date: string; summary: string; url: string; outlet: string };
type Scores = Partial<Record<PillarId, number>>;
type Evidence = Partial<Record<PillarId, Source[]>>;
type Second =
  | { kind: "shift"; aLabel: string; bLabel: string; a: Scores; b: Scores; note: string; sources: Source[] }
  | { kind: "coverage"; note: string; items: { topic: string; detail: string; url: string; outlet: string; date: string }[] };

type Group = "Independent / Streaming" | "Podcast / Digital Network" | "Late-Night / Interview" | "Cable News Anchor / Host";

type Commentator = {
  id: string;
  name: string;
  outlet: string;
  group: Group;
  role: "opinion" | "anchor" | "opinion-host-cable";
  scores: Scores;
  evidence: Evidence;
  second: Second;
  caveat?: string;
};

const ANCHOR_NOTE = "No stated personal stance — news anchor";

const COMMENTATORS: Commentator[] = [
  {
    id: "hasan",
    name: "Hasan Piker",
    outlet: "Twitch / YouTube",
    group: "Independent / Streaming",
    role: "opinion",
    scores: { economic: 85, healthcare: 90, immigration: 72, foreign: 78, freedom: 75, guns: 78 },
    evidence: {
      healthcare: [
        { date: "Aug 2021", summary: "Business Insider profile: Piker advocates for \"Medicare for All,\" gun control, and \"alternatives to capitalism.\"", url: "https://www.businessinsider.com/hasan-piker-hasanabi-twitch-interview-stream-video-profile-2021-8", outlet: "Business Insider" },
        { date: "Jul 2024", summary: "New York Times: he argues voters can be won over by generous social programs such as Medicare for All.", url: "https://en.wikipedia.org/wiki/Hasan_Piker", outlet: "The New York Times (via Wikipedia)" },
      ],
      economic: [
        { date: "Aug 2021", summary: "Business Insider profile lists advocacy for alternatives to capitalism among his recurring themes.", url: "https://www.businessinsider.com/hasan-piker-hasanabi-twitch-interview-stream-video-profile-2021-8", outlet: "Business Insider" },
        { date: "Sep 2026", summary: "Praised the Tennessee Valley Authority and publicly owned broadband in Chattanooga as models to roll out nationwide.", url: "https://www.timesfreepress.com/news/2026/sep/22/hasan-piker-praises-tva-chattanooga-internet-as/", outlet: "Chattanooga Times Free Press" },
      ],
      guns: [
        { date: "Aug 2021", summary: "Business Insider profile lists gun control among the policy ideas he advocates on stream.", url: "https://www.businessinsider.com/hasan-piker-hasanabi-twitch-interview-stream-video-profile-2021-8", outlet: "Business Insider" },
      ],
      immigration: [
        { date: "2017", summary: "Opposed the 2017 travel ban on visitors from several majority-Muslim countries.", url: "https://www.huffpost.com/entry/the-hypocrisy-of-muslimban-is-tenfold-and-will-hurt_b_588fa1f6e4b080b3dad6f9b6", outlet: "HuffPost" },
      ],
      foreign: [
        { date: "Dec 2024", summary: "CNN: Piker calls himself \"an outspoken advocate for Palestinian emancipation.\"", url: "https://edition.cnn.com/2024/12/05/tech/twitch-controversy-israel-palestine/index.html", outlet: "CNN" },
        { date: "2025", summary: "Current Affairs interview centers on his criticism of U.S. support for Israel's war in Gaza and of U.S. foreign policy.", url: "https://www.currentaffairs.org/news/hasan-piker-on-streaming-zohran-mamdani-and-the-future-of-socialism", outlet: "Current Affairs" },
      ],
      freedom: [
        { date: "Oct 2025", summary: "NPR Morning Edition: he warned that suppressing speech the administration deems unacceptable could erode constitutional protections.", url: "https://www.vpm.org/npr-news/npr-news/2025-10-08/hasan-piker-who-was-supposed-to-debate-charlie-kirk-on-the-state-of-free-speech", outlet: "NPR (via VPM)" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "No earlier baseline collected",
      bLabel: "Current documented positions",
      a: {},
      b: {},
      note: "This prototype pass found no clearly documented change in Piker's issue positions over time. His second trace is kept blank rather than invented; a transcript-based build would test this properly.",
      sources: [],
    },
  },
  {
    id: "seder",
    name: "Sam Seder",
    outlet: "The Majority Report (podcast / YouTube)",
    group: "Podcast / Digital Network",
    role: "opinion",
    scores: { foreign: 75 },
    caveat: "Only one pillar had a citable, dated statement in this pass. The show describes its own commentary in ideological terms; that is a self-description, not an issue position, so it was not turned into scores.",
    evidence: {
      foreign: [
        { date: "2003–2004", summary: "Seder recalled opposing the Iraq War from the start, calling it \"a disaster,\" and dates the show's origin to the disputed 2000 election.", url: "https://gothamist.com/arts-entertainment/sam-seder-director-writer-comedian-co-host-the-majority-report", outlet: "Gothamist" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "No earlier baseline collected",
      bLabel: "Current documented positions",
      a: {},
      b: {},
      note: "No documented issue-position shift was found for Seder in this pass. His archive of daily episodes is a strong candidate for transcript-based scoring.",
      sources: [
        { date: "—", summary: "The show's About page describes its format as daily political news commentary and longform conversations.", url: "https://majorityreportradio.com/about/", outlet: "The Majority Report" },
      ],
    },
  },
  {
    id: "tyt",
    name: "The Young Turks (Cenk Uygur / Ana Kasparian)",
    outlet: "TYT Network",
    group: "Podcast / Digital Network",
    role: "opinion",
    scores: { economic: 78, healthcare: 88, climate: 82, education: 82, guns: 78, voting: 85, criminal: 45 },
    caveat: "TYT is scored as a network. Criminal Justice reflects Ana Kasparian's documented statements since 2023; before 2023 she advocated criminal justice reform.",
    evidence: {
      healthcare: [
        { date: "Jun 2019", summary: "TYT's 2019 economic pledge asked presidential candidates to support Medicare for All, the Green New Deal, higher wages, college for all, and ending private campaign financing.", url: "https://join.tyt.com/pledge/", outlet: "TYT" },
      ],
      climate: [
        { date: "Jun 2019", summary: "The same pledge included the Green New Deal.", url: "https://join.tyt.com/pledge/", outlet: "TYT" },
      ],
      education: [
        { date: "Jun 2019", summary: "The same pledge included college for all; Kasparian had also argued education should be free.", url: "https://join.tyt.com/pledge/", outlet: "TYT" },
      ],
      voting: [
        { date: "Dec 2016", summary: "Kasparian gave a TEDx talk on campaign finance reform: contribution limits, disclosure, and public financing. Uygur has called campaign finance reform the \"only one issue.\"", url: "https://www.youtube.com/watch?v=-L2_g9bJr-4", outlet: "TEDx (YouTube)" },
      ],
      guns: [
        { date: "2018", summary: "TYT coverage of the Parkland school shooting called for gun control (documented on TYT's Wikipedia entry, citing a Cambridge PhD study of the network).", url: "https://en.wikipedia.org/wiki/The_Young_Turks", outlet: "Wikipedia" },
      ],
      criminal: [
        { date: "Nov 2024", summary: "Kasparian criticized California's governor and legislature for what she considers \"soft-on-crime\" politics.", url: "https://www.mediaite.com/news/the-young-turks-ana-kasparian-calls-gavin-newsom-the-worst-governor-in-the-country-by-a-lot/", outlet: "Mediaite" },
        { date: "Before 2023", summary: "Earlier, she advocated criminal justice reform and called private prisons \"hideous institutions\" (TYT video, cited on her Wikipedia entry).", url: "https://en.wikipedia.org/wiki/Ana_Kasparian", outlet: "Wikipedia" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "Kasparian before 2023",
      bLabel: "Kasparian since 2023",
      a: { criminal: 78, housing: 75 },
      b: { criminal: 40 },
      note: "Ana Kasparian is the clearest documented shift in this set. Before 2023 she advocated criminal justice reform and said everyone should have access to affordable housing. Since 2023 she has described herself as \"unaligned\" and criticized policies she sees as soft on crime, homelessness, and immigration.",
      sources: [
        { date: "Sep 30, 2024", summary: "Her essay \"Independent and Unaligned\": she writes that readers are correct that she has changed. She traces the shift to 2022–2023.", url: "https://kasparian.substack.com/p/independent-and-unaligned", outlet: "Unaligned (Substack)" },
        { date: "2024", summary: "Said she \"woke up\" while describing her changed views on crime and homelessness.", url: "https://en.wikipedia.org/wiki/Ana_Kasparian", outlet: "Fox News (via Wikipedia)" },
        { date: "Dec 2024", summary: "Criticized officials for downplaying immigration issues, while condemning deportations of law-abiding immigrants.", url: "https://www.mediaite.com/news/i-was-an-idiot-young-turks-host-ana-kasparian-blasts-media-over-migrant-crisis-in-wild-glenn-beck-interview/", outlet: "Mediaite" },
      ],
    },
  },
  {
    id: "pbd",
    name: "Patrick Bet-David",
    outlet: "PBD Podcast / Valuetainment",
    group: "Podcast / Digital Network",
    role: "opinion",
    scores: { voting: 25 },
    caveat: "Only Electoral Rights had a citable, dated position in this pass. His views on other pillars are mostly expressed inside long video debates, which need transcript review before scoring.",
    evidence: {
      voting: [
        { date: "Sep 2024", summary: "The Spectator reports that, like Trump, Bet-David believes the 2020 election was stolen.", url: "https://spectator.com/article/inside-the-unlikely-success-of-patrick-bet-david/", outlet: "The Spectator" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "No earlier baseline collected",
      bLabel: "Current documented positions",
      a: {},
      b: {},
      note: "No documented issue-position shift was collected for Bet-David in this pass.",
      sources: [],
    },
  },
  {
    id: "pool",
    name: "Tim Pool",
    outlet: "Timcast",
    group: "Podcast / Digital Network",
    role: "opinion",
    scores: { foreign: 60 },
    caveat: "Foreign Policy shows his July 2026 statement. In 2024 he had called Ukraine \"one of the greatest enemies of our nation.\"",
    evidence: {
      foreign: [
        { date: "2024", summary: "Criticized aid to Ukraine and called Ukraine \"one of the greatest enemies of our nation.\"", url: "https://www.cnn.com/2024/09/07/media/tenet-media-russia-rt-tim-pool-dave-rubin-lauren-chen/index.html", outlet: "CNN" },
        { date: "Jul 2026", summary: "Recanted, saying he now saw Ukraine as \"fighting for their very existence.\"", url: "https://en.wikipedia.org/wiki/Tim_Pool", outlet: "Wikipedia (citing t-online)" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "Earlier (2011–2019)",
      bLabel: "Later (2020 onward)",
      a: {},
      b: { foreign: 60 },
      note: "Pool's documented change is about political alignment more than single issues: in 2011 he livestreamed Occupy Wall Street and called himself \"an activist 100%\"; in 2019 Politico reported he described himself as a Bernie Sanders supporter; in August 2020 he announced support for Trump, saying he felt alienated by changes he perceived in his former political circles. On Foreign Policy, his Ukraine view changed again in 2026. None of the earlier statements maps cleanly to one pillar, so the earlier trace is shown in the sources rather than as numbers.",
      sources: [
        { date: "Nov 2011", summary: "On the Media: \"I consider myself an activist 100%\" (Occupy Wall Street).", url: "https://en.wikipedia.org/wiki/Tim_Pool", outlet: "Wikipedia (citing On the Media)" },
        { date: "Aug 2020", summary: "Announced support for Trump, saying he felt alienated by changes he perceived in his former political circles.", url: "https://www.thedailybeast.com/youtube-star-tim-pools-news-site-collapses-amid-allegations-he-took-a-cat-hostage", outlet: "The Daily Beast" },
        { date: "Jul 2026", summary: "Reversed his earlier criticism of Ukraine.", url: "https://en.wikipedia.org/wiki/Tim_Pool", outlet: "Wikipedia (citing t-online)" },
      ],
    },
  },
  {
    id: "shapiro",
    name: "Ben Shapiro",
    outlet: "The Daily Wire",
    group: "Podcast / Digital Network",
    role: "opinion",
    scores: { economic: 15, healthcare: 18, climate: 25, criminal: 18, guns: 15, tech: 35 },
    evidence: {
      economic: [
        { date: "2022", summary: "Washington Post summary of his positions: backed privatizing Social Security and lowering taxes on the very wealthy.", url: "https://www.washingtonpost.com/politics/2022/02/24/these-vaccine-skeptics-are-outperforming-news-outlets-facebook-twitter-study-finds/", outlet: "The Washington Post" },
        { date: "Mar 2024", summary: "Said on his show that \"No one in the United States should be retiring at 65 years old.\"", url: "https://www.mediamatters.org/ben-shapiro/ben-shapiro-no-one-united-states-should-be-retiring-65-years-old", outlet: "Media Matters" },
      ],
      healthcare: [
        { date: "2022", summary: "Washington Post summary: backed repealing the Affordable Care Act.", url: "https://www.washingtonpost.com/politics/2022/02/24/these-vaccine-skeptics-are-outperforming-news-outlets-facebook-twitter-study-finds/", outlet: "The Washington Post" },
        { date: "2021", summary: "Said he was vaccinated against COVID-19 but opposed vaccine mandates; The Daily Wire vowed to defy the federal mandate.", url: "https://en.wikipedia.org/wiki/Ben_Shapiro", outlet: "TheWrap (via Wikipedia)" },
      ],
      climate: [
        { date: "2021", summary: "Said a 4 °C rise over the next century did not amount to an emergency; The Independent quoted UN, NASA, and IPCC findings rejecting that view.", url: "https://www.independent.co.uk/climate-change/news/ben-shapiro-global-warming-4c-b1831951.html", outlet: "The Independent" },
      ],
      criminal: [
        { date: "—", summary: "Advocate of capital punishment who \"strongly\" supports it remaining legal (Wikipedia, citing a Shapiro video).", url: "https://en.wikipedia.org/wiki/Ben_Shapiro", outlet: "Wikipedia" },
      ],
      guns: [
        { date: "Oct 2017", summary: "After the Las Vegas shooting, argued that \"banning all guns would be unwise as well as immoral\" and that no law short of confiscation would have prevented recent mass shootings.", url: "http://jewishjournal.com/opinion/ben-shapiro/225637/good-gun-policy-starts-reality/", outlet: "Jewish Journal" },
      ],
      tech: [
        { date: "Mar 2018", summary: "Argued Facebook's algorithm change targeted outlets like his and that platforms are not transparent enough.", url: "https://en.wikipedia.org/wiki/Ben_Shapiro", outlet: "Politico (via Wikipedia)" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "Earlier statements",
      bLabel: "Later statements",
      a: {},
      b: {},
      note: "Two documented reversals sit outside the 12 pillars or concern candidates rather than issues: in 2003 he wrote that Israel should be allowed to \"transfer\" Palestinians, and later called that view \"both inhumane and impractical\"; in 2016 he wrote he would \"never vote for Donald Trump\" and later supported him. Shown as context only.",
      sources: [
        { date: "2003 → later", summary: "Reversed his 2003 column on transferring Palestinians.", url: "https://www.vox.com/policy-and-politics/2018/7/19/17593174/mark-duplass-ben-shapiro-apology", outlet: "Vox" },
      ],
    },
  },
  {
    id: "maher",
    name: "Bill Maher",
    outlet: "Real Time / Club Random",
    group: "Late-Night / Interview",
    role: "opinion",
    scores: { healthcare: 88, climate: 78, criminal: 28, immigration: 45, foreign: 45, freedom: 85, guns: 65 },
    evidence: {
      healthcare: [
        { date: "Since 2011", summary: "Supports a Medicare-for-All single-payer system and has agreed with the proposal consistently since 2011.", url: "https://www.youtube.com/watch?v=YLAsvHlNPyg", outlet: "Real Time clip (YouTube)" },
      ],
      climate: [
        { date: "2001", summary: "Salon profile: describes himself as an environmentalist and spoke in favor of the Kyoto treaty.", url: "https://www.salon.com/2001/08/01/maher_4/", outlet: "Salon" },
      ],
      criminal: [
        { date: "—", summary: "Supports the death penalty (Wikipedia summary of his views).", url: "https://en.wikipedia.org/wiki/Bill_Maher", outlet: "Wikipedia" },
      ],
      immigration: [
        { date: "Nov 2015", summary: "Opposed the U.S. accepting Syrian refugees, arguing their values were at odds with American values.", url: "https://www.thedailybeast.com/articles/2015/11/20/bill-maher-criticizes-syrian-refugees-their-values-are-at-odds-with-our-values", outlet: "The Daily Beast" },
        { date: "2021", summary: "After the U.S. withdrawal from Afghanistan, urged America to take in Afghan refugees.", url: "https://thehill.com/homenews/media/569833-maher-afghanistan-shows-woke-americans-what-real-oppression-looks-like/", outlet: "The Hill" },
      ],
      foreign: [
        { date: "2003 onward", summary: "Opposed the Iraq War from the beginning.", url: "https://www.avclub.com/bill-maher-1798214911", outlet: "The A.V. Club" },
        { date: "2016", summary: "Said he favors a strong military but is disenchanted with its size and with defense spending.", url: "https://www.thedailybeast.com/articles/2016/04/22/bill-maher-rips-u-s-military-the-most-ridiculous-mass-murder-machine-the-world-has-ever-seen", outlet: "The Daily Beast" },
      ],
      freedom: [
        { date: "2023", summary: "Club Random: \"I always was for smoking pot, and leaving ... our private lives whatever way we want as long as it doesn't hurt anybody else.\"", url: "https://www.youtube.com/watch?v=zEn2Qce80VI", outlet: "Club Random (YouTube)" },
      ],
      guns: [
        { date: "2013", summary: "Criticized the Second Amendment and called a bipartisan background-check bill \"so marginal\"; he is a gun owner who says he is glad guns exist.", url: "https://www.politico.com/story/2013/04/bill-maher-2nd-amendment-090023", outlet: "Politico" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "Earlier (2015)",
      bLabel: "Later (2021)",
      a: { immigration: 30 },
      b: { immigration: 60 },
      note: "Maher's immigration comments differ by group and moment: opposed admitting Syrian refugees in 2015, urged taking in Afghan refugees in 2021, and has criticized both parties' approaches at different times. Healthcare (Medicare for All) has stayed consistent since 2011.",
      sources: [
        { date: "Nov 2015", summary: "Opposed accepting Syrian refugees.", url: "https://www.thedailybeast.com/articles/2015/11/20/bill-maher-criticizes-syrian-refugees-their-values-are-at-odds-with-our-values", outlet: "The Daily Beast" },
        { date: "2021", summary: "Urged America to take in Afghan refugees.", url: "https://thehill.com/homenews/media/569833-maher-afghanistan-shows-woke-americans-what-real-oppression-looks-like/", outlet: "The Hill" },
      ],
    },
  },
  {
    id: "tapper",
    name: "Jake Tapper",
    outlet: "CNN",
    group: "Cable News Anchor / Host",
    role: "anchor",
    scores: {},
    evidence: {},
    second: {
      kind: "coverage",
      note: "Tapper is a straight-news anchor, so the first trace (personal stance) is intentionally blank on every pillar. The second trace describes coverage and framing documented by outside reporting, not his personal views.",
      items: [
        { topic: "Electoral Rights / campaigns", detail: "Known for challenging politicians of all stripes on State of the Union, including asking Trump whether he would denounce support from David Duke.", url: "http://www.businessinsider.com/cnn-anchor-jake-tapper-donald-trump-david-duke-kkk-2016-2", outlet: "Business Insider", date: "2016" },
        { topic: "Debate moderation", detail: "Co-moderated the June 2024 presidential debate; critics faulted the moderators for not fact-checking false statements.", url: "https://www.washingtonpost.com/style/media/2024/06/27/cnn-tapper-bash-debate-fact-check/", outlet: "The Washington Post", date: "Jun 2024" },
        { topic: "Foreign Policy / Israel", detail: "Critics, including some CNN staff, said his Gaza war coverage was slanted in Israel's favor; this is criticism of framing, not a stated personal position.", url: "https://www.theguardian.com/media/2024/feb/04/cnn-staff-pro-israel-bias", outlet: "The Guardian", date: "Feb 2024" },
        { topic: "Books / reporting", detail: "Wrote The Outpost about U.S. troops in Afghanistan, which reviewers described as a critical account of how the war went off the rails.", url: "https://en.wikipedia.org/wiki/Jake_Tapper", outlet: "Wikipedia", date: "2012" },
      ],
    },
  },
  {
    id: "collins",
    name: "Kaitlan Collins",
    outlet: "CNN",
    group: "Cable News Anchor / Host",
    role: "anchor",
    scores: {},
    evidence: {},
    second: {
      kind: "coverage",
      note: "Collins is a straight-news anchor, so the first trace (personal stance) is intentionally blank on every pillar. The second trace describes documented reporting moments and coverage focus.",
      items: [
        { topic: "White House coverage", detail: "As pool reporter, questioned Trump about Putin and Michael Cohen and was barred from a Rose Garden event that afternoon; CNN called it retaliatory.", url: "https://www.npr.org/2018/07/25/632518447/white-house-reporter-says-she-was-banned-from-press-event-for-inappropriate-ques", outlet: "NPR", date: "Jul 2018" },
        { topic: "Electoral Rights / fact-checking", detail: "Moderated CNN's May 2023 town hall with Trump; CNN's own media analysis said she was \"largely receiving praise for her relentless fact-checking.\"", url: "https://edition.cnn.com/2023/05/11/media/cnn-town-hall-donald-trump-reliable-sources", outlet: "CNN Business", date: "May 2023" },
        { topic: "Career focus", detail: "Covered the Trump administration first for The Daily Caller, then for CNN, and became chief White House correspondent in 2021.", url: "https://www.forbes.com/sites/gabbyshacknai/2021/02/01/how-cnns-kaitlan-collins-built-a-career-covering-trump-and-became-the-networks-youngest-chief-white-house-correspondent/", outlet: "Forbes", date: "Feb 2021" },
      ],
    },
  },
  {
    id: "joe",
    name: "Joe Scarborough",
    outlet: "MSNBC / Morning Joe",
    group: "Cable News Anchor / Host",
    role: "opinion-host-cable",
    scores: { guns: 75 },
    caveat: "Scarborough is a cable host who gives opinions, unlike a straight-news anchor. His current trace shows only Gun Policy, where a dated on-air statement was verified.",
    evidence: {
      guns: [
        { date: "Feb 16, 2018", summary: "After Parkland, said on Morning Joe \"We need to take away these weapons of war,\" while calling himself a Second Amendment supporter.", url: "https://dailycaller.com/2018/02/16/joe-scarborough-weapons-of-war/", outlet: "The Daily Caller" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "In Congress (1995–2001)",
      bLabel: "Recent on-air (2018)",
      a: { economic: 22, education: 12, healthcare: 30, foreign: 25 },
      b: { guns: 75 },
      note: "Scarborough's earlier trace comes from his House voting record (1995–2001): he led a task force seeking to move money and authority out of the federal Department of Education, voted for the Medicare Preservation Act cutting projected Medicare growth, voted against the 1996 minimum-wage increase, and sponsored a bill to withdraw from the United Nations. In 2017 he departed his party and registered as an independent.",
      sources: [
        { date: "1995–2001", summary: "Congressional record summary, including the education task force and UN withdrawal bill.", url: "https://en.wikipedia.org/wiki/Joe_Scarborough", outlet: "Wikipedia" },
        { date: "1995", summary: "House roll call 731, Medicare Preservation Act of 1995.", url: "https://clerk.house.gov/evs/1995/roll731.xml", outlet: "Office of the Clerk, U.S. House" },
        { date: "Jul 2017", summary: "Told Colbert he would no longer be a member of his party; later registered as an independent.", url: "https://en.wikipedia.org/wiki/Joe_Scarborough", outlet: "Politico (via Wikipedia)" },
        { date: "Feb 2018", summary: "Called for removing military-style rifles from civilian ownership.", url: "https://dailycaller.com/2018/02/16/joe-scarborough-weapons-of-war/", outlet: "The Daily Caller" },
      ],
    },
  },
  {
    id: "tarlov",
    name: "Jessica Tarlov",
    outlet: "Fox News / The Five (alternating co-host)",
    group: "Cable News Anchor / Host",
    role: "opinion-host-cable",
    scores: { freedom: 72 },
    caveat: "Only Personal Freedom had a citable, dated position in this pass: the Los Angeles Times described her as pro-choice when the Supreme Court overturned Roe v. Wade. In a PBS interview she said working alongside colleagues gave her \"a new take on gun culture,\" which is a change in perspective but not a stated policy position.",
    evidence: {
      freedom: [
        { date: "Jun 2022", summary: "On the day the Supreme Court overturned Roe v. Wade, The Five's producers made sure Tarlov, described by the Los Angeles Times as pro-choice, was given a forum.", url: "https://en.wikipedia.org/wiki/Jessica_Tarlov", outlet: "Los Angeles Times (via Wikipedia)" },
      ],
      guns: [
        { date: "2026", summary: "PBS NewsHour interview: \"I have a new take on gun culture from being around people who grew up with guns, hunters, conservationists.\"", url: "https://www.pbs.org/newshour/show/jessica-tarlov-on-navigating-political-differences-and-her-new-book-i-disagree", outlet: "PBS NewsHour" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "No earlier baseline collected",
      bLabel: "Current documented positions",
      a: {},
      b: {},
      note: "No documented change in a scored position was found for Tarlov in this pass. Her PBS remark about a new take on gun culture is noted under Gun Policy, but it does not state a before-and-after position.",
      sources: [],
    },
  },
  {
    id: "watters",
    name: "Jesse Watters",
    outlet: "Fox News / The Five, Jesse Watters Primetime",
    group: "Cable News Anchor / Host",
    role: "opinion-host-cable",
    scores: { climate: 15, immigration: 18, foreign: 22 },
    evidence: {
      climate: [
        { date: "Aug 8, 2023", summary: "On The Five, called climate change \"a psyop against the American people\" meant to make people anxious so government can \"spend more money.\"", url: "https://www.mediamatters.org/fox-news/fox-news-jesse-watters-says-climate-change-psyop-make-people-anxious-and-raise-taxes", outlet: "Media Matters (clip transcript)" },
      ],
      immigration: [
        { date: "2025", summary: "Backed the administration's claim that Kilmar Abrego Garcia, who was deported, was tied to MS-13, citing the Chicago Bulls hat he wore.", url: "https://www.independent.co.uk/news/world/americas/us-politics/jesse-waters-fox-news-ms13-b2734399.html", outlet: "The Independent" },
      ],
      foreign: [
        { date: "Sep 2025", summary: "Said of the United Nations, \"What we need to do is either leave the U.N. or we need to bomb it\"; sources indicate he later apologized.", url: "https://en.wikipedia.org/wiki/Jesse_Watters", outlet: "Wikipedia (citing Reuters)" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "No earlier baseline collected",
      bLabel: "Current documented positions",
      a: {},
      b: {},
      note: "No documented issue-position shift was collected for Watters in this pass.",
      sources: [],
    },
  },
  {
    id: "gutfeld",
    name: "Greg Gutfeld",
    outlet: "Fox News / The Five, Gutfeld!",
    group: "Cable News Anchor / Host",
    role: "opinion-host-cable",
    scores: { freedom: 85, guns: 18, foreign: 35 },
    evidence: {
      freedom: [
        { date: "Nov 5, 2021", summary: "Fox News column headlined \"We should legalize drugs, and here's why,\" arguing the drug war keeps failing and discussing legalization including heroin.", url: "https://www.foxnews.com/opinion/greg-gutfeld-legalize-drugs", outlet: "Fox News" },
      ],
      guns: [
        { date: "Jul 2023", summary: "On The Five, suggested sanctuary cities for people who want to have guns.", url: "https://www.thewrap.com/greg-gutfeld-gun-sanctuary-cities-fox-news-video/", outlet: "TheWrap" },
      ],
      foreign: [
        { date: "Jun 2023", summary: "Questioned U.S. weapons spending on Ukraine and highlighted voices saying \"the war's got to end.\"", url: "https://www.foxnews.com/opinion/greg-gutfeld-why-does-no-one-want-talk-about-war-ukraine", outlet: "Fox News" },
        { date: "Mar 2022", summary: "Said media were emotionally manipulating viewers with Ukraine footage; Fox correspondent Benjamin Hall, reporting from Kyiv, pushed back.", url: "https://en.wikipedia.org/wiki/Greg_Gutfeld", outlet: "Wikipedia" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "No earlier baseline collected",
      bLabel: "Current documented positions",
      a: {},
      b: {},
      note: "No documented issue-position shift was collected for Gutfeld in this pass.",
      sources: [],
    },
  },
  {
    id: "perino",
    name: "Dana Perino",
    outlet: "Fox News / The Five, America's Newsroom",
    group: "Cable News Anchor / Host",
    role: "opinion-host-cable",
    scores: { economic: 18 },
    caveat: "Only Economic Policy had a citable, dated position in this pass. She served as White House press secretary for George W. Bush, but that role spoke for the administration, so it was not scored as her personal stance.",
    evidence: {
      economic: [
        { date: "Dec 18, 2026", summary: "Fox News clip description: Perino \"advocates for free market capitalism and warns against the negative impacts of government control.\"", url: "https://www.foxnews.com/video/6409909651112", outlet: "Fox News" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "No earlier baseline collected",
      bLabel: "Current documented positions",
      a: {},
      b: {},
      note: "No documented issue-position shift was collected for Perino in this pass.",
      sources: [],
    },
  },
  {
    id: "ford",
    name: "Harold Ford Jr.",
    outlet: "Fox News / The Five (alternating co-host)",
    group: "Cable News Anchor / Host",
    role: "opinion-host-cable",
    scores: { immigration: 62 },
    caveat: "The current trace shows only Immigration, from an October 2025 segment. His earlier trace comes from his House voting record (1997–2007), the same approach used for Scarborough.",
    evidence: {
      immigration: [
        { date: "Oct 8, 2025", summary: "Fox News clip title: \"Harold Ford Jr criticizes Trump admin's 'hierarchy of deportations'\" on The Five.", url: "https://www.foxnews.com/video/6382372095112", outlet: "Fox News" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "In Congress (1997–2007)",
      bLabel: "Recent on-air (2025)",
      a: { healthcare: 68, climate: 74, criminal: 70, immigration: 35, education: 75, guns: 68, voting: 72, economic: 60 },
      b: { immigration: 62 },
      note: "Ford's earlier trace comes from his House record: voted yes on building a border fence (2006) while rated 0% by FAIR; voted no on school vouchers and rated 91% by the NEA; voted yes on starting Kyoto implementation and rated 90% by the LCV; voted for alternative sentencing instead of more prisons; supported smart-gun technology and voted no on shortening the gun waiting period; voted no on photo ID for federal elections and backed campaign finance reform; supported letting Medicare negotiate drug prices; opposed Social Security privatization and supported minimum-wage increases.",
      sources: [
        { date: "1997–2007", summary: "Issue-by-issue vote and statement record for Harold Ford Jr.", url: "https://ontheissues.org/house/Harold_Ford.htm", outlet: "OnTheIssues" },
        { date: "Oct 8, 2025", summary: "Criticized the administration's \"hierarchy of deportations.\"", url: "https://www.foxnews.com/video/6382372095112", outlet: "Fox News" },
      ],
    },
  },
  {
    id: "compagno",
    name: "Emily Compagno",
    outlet: "Fox News / The Five (co-host since Sep 2026)",
    group: "Cable News Anchor / Host",
    role: "opinion-host-cable",
    scores: {},
    caveat: "Compagno became a full-time co-host of The Five on September 8, 2026. No citable, dated issue position was verified for her in this pass, so all 12 pillars are blank rather than estimated.",
    evidence: {},
    second: {
      kind: "shift",
      aLabel: "No earlier baseline collected",
      bLabel: "Current documented positions",
      a: {},
      b: {},
      note: "No documented issue positions or shifts were collected for Compagno in this pass. Her background is as a criminal defense attorney and former co-host of Outnumbered.",
      sources: [
        { date: "Aug 24, 2026", summary: "Fox News Media announced Compagno as a full-time co-host of The Five, joining Gutfeld, Perino, Watters, and the rotating seat held by Ford Jr. and Tarlov.", url: "https://www.foxnews.com/press/2026/08/emily-compagno-named-co-host-of-fox-news-channels-the-five", outlet: "Fox News Media" },
      ],
    },
  },
  {
    id: "cenk",
    name: "Cenk Uygur",
    outlet: "The Young Turks (co-creator / host)",
    group: "Podcast / Digital Network",
    role: "opinion",
    scores: { healthcare: 88, voting: 85 },
    caveat: "Only pillars with a citable statement tied to Uygur personally, or to TYT's own 2019 pledge, are scored. Other pillars are blank rather than estimated.",
    evidence: {
      healthcare: [
        { date: "Jun 2019", summary: "TYT's 2019 economic pledge, issued by the network Uygur co-created, asked presidential candidates to support Medicare for All, the Green New Deal, higher wages, college for all, and ending private campaign financing.", url: "https://join.tyt.com/pledge/", outlet: "TYT" },
      ],
      voting: [
        { date: "Dec 2016", summary: "Uygur has called campaign finance reform the \"only one issue.\" Co-host Kasparian gave a TEDx talk on contribution limits, disclosure, and public financing.", url: "https://www.youtube.com/watch?v=-L2_g9bJr-4", outlet: "TEDx (YouTube)" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "No earlier baseline collected",
      bLabel: "Current documented positions",
      a: {},
      b: {},
      note: "No clearly documented change in Uygur's issue positions was collected in this pass, so his second trace is kept blank rather than invented.",
      sources: [],
    },
  },
  {
    id: "ana",
    name: "Ana Kasparian",
    outlet: "The Young Turks (co-host / executive producer)",
    group: "Podcast / Digital Network",
    role: "opinion",
    scores: { healthcare: 88, education: 82, voting: 85, criminal: 45 },
    caveat: "Criminal Justice reflects Kasparian's documented statements since 2023; before 2023 she advocated criminal justice reform.",
    evidence: {
      healthcare: [
        { date: "Jun 2019", summary: "TYT's 2019 economic pledge asked presidential candidates to support Medicare for All, the Green New Deal, higher wages, college for all, and ending private campaign financing.", url: "https://join.tyt.com/pledge/", outlet: "TYT" },
      ],
      education: [
        { date: "Jun 2019", summary: "The same pledge included college for all; Kasparian had also argued education should be free.", url: "https://join.tyt.com/pledge/", outlet: "TYT" },
      ],
      voting: [
        { date: "Dec 2016", summary: "Kasparian gave a TEDx talk on campaign finance reform: contribution limits, disclosure, and public financing.", url: "https://www.youtube.com/watch?v=-L2_g9bJr-4", outlet: "TEDx (YouTube)" },
      ],
      criminal: [
        { date: "Nov 2024", summary: "Kasparian criticized California's governor and legislature for what she considers \"soft-on-crime\" politics.", url: "https://www.mediaite.com/news/the-young-turks-ana-kasparian-calls-gavin-newsom-the-worst-governor-in-the-country-by-a-lot/", outlet: "Mediaite" },
        { date: "Before 2023", summary: "Earlier, she advocated criminal justice reform and called private prisons \"hideous institutions\" (TYT video, cited on her Wikipedia entry).", url: "https://en.wikipedia.org/wiki/Ana_Kasparian", outlet: "Wikipedia" },
      ],
    },
    second: {
      kind: "shift",
      aLabel: "Kasparian before 2023",
      bLabel: "Kasparian since 2023",
      a: { criminal: 78, housing: 75 },
      b: { criminal: 40 },
      note: "Ana Kasparian is the clearest documented shift in this set. Before 2023 she advocated criminal justice reform and said everyone should have access to affordable housing. Since 2023 she has described herself as \"unaligned\" and criticized policies she sees as soft on crime, homelessness, and immigration.",
      sources: [
        { date: "Sep 30, 2024", summary: "Her essay \"Independent and Unaligned\": she writes that readers are correct that she has changed. She traces the shift to 2022–2023.", url: "https://kasparian.substack.com/p/independent-and-unaligned", outlet: "Unaligned (Substack)" },
        { date: "Dec 2024", summary: "Criticized officials for downplaying immigration issues, while condemning deportations of law-abiding immigrants.", url: "https://www.mediaite.com/news/i-was-an-idiot-young-turks-host-ana-kasparian-blasts-media-over-migrant-crisis-in-wild-glenn-beck-interview/", outlet: "Mediaite" },
      ],
    },
  },
  {
    id: "emma",
    name: "Emma Vigeland",
    outlet: "The Majority Report (co-host since 2020)",
    group: "Podcast / Digital Network",
    role: "opinion",
    scores: {},
    caveat: "No citable, dated issue position was verified for Vigeland in this pass, so all 12 pillars are blank rather than estimated.",
    evidence: {},
    second: {
      kind: "shift",
      aLabel: "No earlier baseline collected",
      bLabel: "Current documented positions",
      a: {},
      b: {},
      note: "No documented issue positions or shifts were collected for Vigeland in this pass. She has co-hosted The Majority Report since 2020 after working as a reporter and producer for The Young Turks.",
      sources: [
        { date: "—", summary: "Background: co-host of The Majority Report with Sam Seder since 2020; previously a reporter and producer for The Young Turks.", url: "https://en.wikipedia.org/wiki/Emma_Vigeland", outlet: "Wikipedia" },
      ],
    },
  },
];

type Show = {
  id: string;
  name: string;
  network: string;
  imageUrl: string;
  imageKind: "photo" | "logo";
  monogram: string;
  fpId: string;
  hostIds: string[];
  thumbprintId: string;
  thumbprintNote: string;
  bio: string;
  links: ShowLink[];
};

const SHOWS: Show[] = [
  {
    id: "show-tyt",
    name: "The Young Turks",
    network: "TYT Network · YouTube / streaming",
    imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/TYT_logo.svg/330px-TYT_logo.svg.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    imageKind: "logo",
    monogram: "TYT",
    fpId: "tyt",
    hostIds: ["cenk", "ana"],
    thumbprintId: "tyt",
    thumbprintNote: "Show-level thumbprint scored for TYT as a network. Open Cenk Uygur or Ana Kasparian for their individual profiles.",
    bio: "Daily online news and commentary show co-hosted by co-creator Cenk Uygur and Ana Kasparian, live-streamed on YouTube and other platforms since 2002.",
    links: [{ label: "The Young Turks (YouTube)", url: "https://www.youtube.com/@TheYoungTurks" }],
  },
  {
    id: "show-mr",
    name: "The Majority Report",
    network: "Podcast / YouTube",
    imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/60/The_Majority_Report_with_Sam_Seder_logo.svg/330px-The_Majority_Report_with_Sam_Seder_logo.svg.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    imageKind: "logo",
    monogram: "MR",
    fpId: "seder",
    hostIds: ["seder", "emma"],
    thumbprintId: "seder",
    thumbprintNote: "Show-level thumbprint uses host Sam Seder's cited positions. Emma Vigeland is unscored in this pass.",
    bio: "Daily independent news and call-in commentary program hosted by Sam Seder, with co-host Emma Vigeland, launched in 2004.",
    links: [
      { label: "The Majority Report (YouTube)", url: "https://www.youtube.com/@TheMajorityReport" },
      { label: "Patreon", url: "https://www.patreon.com/MajorityReport" },
    ],
  },
  {
    id: "show-five",
    name: "The Five",
    network: "Fox News · Fox Corporation",
    imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/The_Five_logo.png/330px-The_Five_logo.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    imageKind: "logo",
    monogram: "5",
    fpId: "watters",
    hostIds: ["gutfeld", "perino", "watters", "compagno", "tarlov", "ford"],
    thumbprintId: "gutfeld",
    thumbprintNote: "The Five has no single show-level stance score; its hosts are scored individually. Opens Greg Gutfeld's thumbprint — pick any other host chip to switch.",
    bio: "Weekday Fox News panel show with co-hosts Greg Gutfeld, Dana Perino, Jesse Watters, and Emily Compagno, plus a rotating seat held by Jessica Tarlov and Harold Ford Jr.",
    links: [
      { label: "The Five (Fox News)", url: "https://www.foxnews.com/shows/the-five" },
      { label: "Fox News (YouTube)", url: "https://www.youtube.com/@FoxNews" },
    ],
  },
  {
    id: "show-hasan",
    name: "HasanAbi",
    network: "Twitch / YouTube",
    imageUrl: "",
    imageKind: "photo",
    monogram: "HP",
    fpId: "hasan",
    hostIds: ["hasan"],
    thumbprintId: "hasan",
    thumbprintNote: "Solo-host show; the show thumbprint is Hasan Piker's.",
    bio: "Daily news, current-events, and gaming livestream hosted by Hasan Piker under the handle HasanAbi.",
    links: [{ label: "HasanAbi (YouTube)", url: "https://www.youtube.com/@HasanAbi" }],
  },
  {
    id: "show-timcast",
    name: "Timcast IRL",
    network: "Timcast · YouTube / podcast",
    imageUrl: "",
    imageKind: "photo",
    monogram: "TP",
    fpId: "pool",
    hostIds: ["pool"],
    thumbprintId: "pool",
    thumbprintNote: "Flagship-host show; the show thumbprint is Tim Pool's.",
    bio: "Live roundtable podcast and stream hosted by Tim Pool, alongside The Culture War Podcast.",
    links: [{ label: "Timcast IRL (YouTube)", url: "https://www.youtube.com/@TimcastIRL" }],
  },
  {
    id: "show-shapiro",
    name: "The Ben Shapiro Show",
    network: "The Daily Wire",
    imageUrl: "https://upload.wikimedia.org/wikipedia/commons/c/cd/The_Ben_Shapiro_Show_logo.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
    imageKind: "logo",
    monogram: "BS",
    fpId: "shapiro",
    hostIds: ["shapiro"],
    thumbprintId: "shapiro",
    thumbprintNote: "Solo-host show; the show thumbprint is Ben Shapiro's.",
    bio: "Daily political and cultural commentary podcast and video show hosted by Ben Shapiro, produced by The Daily Wire.",
    links: [{ label: "Ben Shapiro (YouTube)", url: "https://www.youtube.com/@BenShapiro" }],
  },
  {
    id: "show-pbd",
    name: "PBD Podcast",
    network: "Valuetainment",
    imageUrl: "",
    imageKind: "photo",
    monogram: "PB",
    fpId: "pbd",
    hostIds: ["pbd"],
    thumbprintId: "pbd",
    thumbprintNote: "Flagship-host show; the show thumbprint is Patrick Bet-David's.",
    bio: "Long-form business, culture, and current-events interview podcast hosted by Patrick Bet-David under Valuetainment.",
    links: [{ label: "PBD Podcast (YouTube)", url: "https://www.youtube.com/@PBDPodcast" }],
  },
  {
    id: "show-maher",
    name: "Real Time with Bill Maher",
    network: "HBO · Warner Bros. Discovery",
    imageUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/Real_Time_with_Bill_Maher.svg/330px-Real_Time_with_Bill_Maher.svg.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
    imageKind: "logo",
    monogram: "RT",
    fpId: "maher",
    hostIds: ["maher"],
    thumbprintId: "maher",
    thumbprintNote: "Solo-host show; the show thumbprint is Bill Maher's.",
    bio: "Weekly HBO panel and interview show hosted by Bill Maher since 2003.",
    links: [{ label: "Real Time (YouTube)", url: "https://www.youtube.com/@RealTime" }],
  },
  {
    id: "show-lead",
    name: "The Lead with Jake Tapper",
    network: "CNN · Warner Bros. Discovery",
    imageUrl: "",
    imageKind: "photo",
    monogram: "JT",
    fpId: "tapper",
    hostIds: ["tapper"],
    thumbprintId: "tapper",
    thumbprintNote: "Straight-news program; the anchor is unscored on personal stance by design, and the second trace uses Coverage & Framing.",
    bio: "Weekday CNN news program anchored by Jake Tapper, the network's Chief Washington Correspondent.",
    links: [
      { label: "CNN Profile", url: "https://www.cnn.com/profiles/jake-tapper-profile" },
      { label: "CNN (YouTube)", url: "https://www.youtube.com/@CNN" },
    ],
  },
  {
    id: "show-source",
    name: "The Source with Kaitlan Collins",
    network: "CNN · Warner Bros. Discovery",
    imageUrl: "",
    imageKind: "photo",
    monogram: "KC",
    fpId: "collins",
    hostIds: ["collins"],
    thumbprintId: "collins",
    thumbprintNote: "Straight-news program; the anchor is unscored on personal stance by design, and the second trace uses Coverage & Framing.",
    bio: "Primetime CNN news program anchored by Kaitlan Collins, the network's Chief White House Correspondent.",
    links: [
      { label: "CNN Profile", url: "https://www.cnn.com/profiles/kaitlan-collins" },
      { label: "CNN (YouTube)", url: "https://www.youtube.com/@CNN" },
    ],
  },
  {
    id: "show-morningjoe",
    name: "Morning Joe",
    network: "MS NOW (formerly MSNBC) · Versant",
    imageUrl: "",
    imageKind: "photo",
    monogram: "MJ",
    fpId: "joe",
    hostIds: ["joe"],
    thumbprintId: "joe",
    thumbprintNote: "Flagship-host thumbprint shown is Joe Scarborough's.",
    bio: "Weekday morning news and commentary program co-hosted by Joe Scarborough since 2007.",
    links: [
      { label: "Morning Joe (MS NOW)", url: "https://www.ms.now/morning-joe" },
      { label: "MS NOW (YouTube)", url: "https://www.youtube.com/@MSNOW" },
    ],
  },
];

const HOSTS: Commentator[] = COMMENTATORS.filter((c) => c.id !== "tyt");

const GROUPS: Group[] = ["Independent / Streaming", "Podcast / Digital Network", "Late-Night / Interview", "Cable News Anchor / Host"];

function byId(id: string): Commentator {
  return COMMENTATORS.find((c) => c.id === id) ?? COMMENTATORS[0];
}

function scoredCount(c: Commentator): number {
  return PILLARS.filter((p) => c.scores[p.id] != null).length;
}

function Radar({ traces }: { traces: { label: string; scores: Scores; color: string; dashed?: boolean }[] }) {
  const theme = useGrokTheme();
  const size = 460;
  const cx = size / 2;
  const cy = size / 2 + 4;
  const R = 150;
  const n = PILLARS.length;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (i: number, v: number) => [cx + Math.cos(angle(i)) * R * (v / 100), cy + Math.sin(angle(i)) * R * (v / 100)];
  const rings = [20, 40, 60, 80, 100];
  return (
    <svg viewBox={"0 0 " + size + " " + size} width="100%" style={{ maxWidth: 520, display: "block", margin: "0 auto" }} role="img" aria-label="Twelve-pillar radar chart">
      {rings.map((r) => (
        <polygon
          key={r}
          points={PILLARS.map((_, i) => pt(i, r).join(",")).join(" ")}
          fill="none"
          stroke={r === 50 ? theme.border.strong : theme.border.default}
          strokeDasharray={r === 50 ? "3 3" : undefined}
        />
      ))}
      {PILLARS.map((p, i) => {
        const [x, y] = pt(i, 100);
        const [lx, ly] = pt(i, 118);
        const anchor = Math.abs(lx - cx) < 8 ? "middle" : lx > cx ? "start" : "end";
        return (
          <g key={p.id}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke={theme.border.subtle} />
            <text x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle" fontSize={12} fill={theme.text.secondary} fontFamily={theme.font.family}>
              {p.short}
            </text>
          </g>
        );
      })}
      {traces.map((t, ti) => {
        const segs: string[] = [];
        for (let i = 0; i < n; i++) {
          const a = t.scores[PILLARS[i].id];
          const b = t.scores[PILLARS[(i + 1) % n].id];
          if (a != null && b != null) {
            const [x1, y1] = pt(i, a);
            const [x2, y2] = pt((i + 1) % n, b);
            segs.push("M" + x1 + " " + y1 + " L" + x2 + " " + y2);
          }
        }
        return (
          <g key={t.label + ti}>
            <path d={segs.join(" ")} fill="none" stroke={t.color} strokeWidth={2.2} strokeDasharray={t.dashed ? "6 4" : undefined} />
            {PILLARS.map((p, i) => {
              const v = t.scores[p.id];
              if (v == null) return null;
              const [x, y] = pt(i, v);
              return <circle key={p.id} cx={x} cy={y} r={4.5} fill={t.dashed ? theme.bg.base : t.color} stroke={t.color} strokeWidth={2} />;
            })}
          </g>
        );
      })}
    </svg>
  );
}

function LegendRow({ items }: { items: { label: string; color: string; dashed?: boolean; hollow?: boolean }[] }) {
  const theme = useGrokTheme();
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "center", fontSize: 13, color: theme.text.secondary }}>
      {items.map((it) => (
        <span key={it.label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <svg width={26} height={10}>
            <line x1={0} y1={5} x2={26} y2={5} stroke={it.color} strokeWidth={2.2} strokeDasharray={it.dashed ? "5 3" : undefined} />
            <circle cx={13} cy={5} r={4} fill={it.hollow ? theme.bg.base : it.color} stroke={it.color} strokeWidth={2} />
          </svg>
          {it.label}
        </span>
      ))}
    </div>
  );
}

type Mark = { value: number; color: string; hollow?: boolean; label: string };

function SpectrumRow({ pillar, marks, selected, onClick, emptyNote }: { pillar: (typeof PILLARS)[number]; marks: Mark[]; selected: boolean; onClick: () => void; emptyNote?: string }) {
  const theme = useGrokTheme();
  const row: CSSProperties = {
    display: "grid",
    gridTemplateColumns: "minmax(120px, 170px) 1fr",
    gap: 12,
    alignItems: "center",
    padding: "8px 8px",
    borderRadius: 8,
    cursor: "pointer",
    outline: selected ? "2px solid " + theme.border.focus : "none",
  };
  return (
    <div style={row} onClick={onClick} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}>
      <div>
        <div style={{ fontSize: 14, color: theme.text.primary, fontWeight: 500 }}>{pillar.name}</div>
        <div style={{ fontSize: 11, color: theme.text.tertiary }}>{pillar.low} → {pillar.high}</div>
      </div>
      <div style={{ position: "relative", height: 26 }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 12, height: 3, borderRadius: 2, background: theme.fill.secondary }} />
        <div style={{ position: "absolute", left: "50%", top: 6, width: 1, height: 15, background: theme.border.strong }} />
        {marks.length === 0 && emptyNote ? (
          <div style={{ position: "absolute", left: 0, top: 4, fontSize: 12, color: theme.text.tertiary, background: theme.bg.base, paddingRight: 6 }}>{emptyNote}</div>
        ) : null}
        {marks.map((m, i) => (
          <div
            key={m.label + i}
            title={m.label + ": " + m.value}
            style={{
              position: "absolute",
              left: "calc(" + m.value + "% - 7px)",
              top: 6,
              width: 14,
              height: 14,
              borderRadius: 9999,
              background: m.hollow ? theme.bg.base : m.color,
              border: "2.5px solid " + m.color,
              boxSizing: "border-box",
            }}
          />
        ))}
      </div>
    </div>
  );
}

function SourceList({ items }: { items: Source[] }) {
  const theme = useGrokTheme();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {items.map((s, i) => (
        <div key={i} style={{ borderTop: i === 0 ? "none" : "1px solid " + theme.border.subtle, paddingTop: i === 0 ? 0 : 10 }}>
          <div style={{ fontSize: 12, color: theme.text.tertiary }}>{s.date} · {s.outlet}</div>
          <div style={{ fontSize: 14, color: theme.text.primary }}>{s.summary}</div>
          <a href={s.url} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: theme.text.accent, wordBreak: "break-all" }}>{"Source: " + s.outlet}</a>
        </div>
      ))}
    </div>
  );
}


function AxisBadge({ axis, label, level }: { axis: string; label: string; level: Level }) {
  const st = LEVEL_STYLE[level];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 10px",
        borderRadius: 999,
        fontSize: 12,
        lineHeight: 1.3,
        fontWeight: 700,
        color: st.color,
        background: st.bg,
        border: `1px solid ${st.border}`,
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: 999, background: st.color, display: "inline-block", flexShrink: 0 }} />
      <span style={{ fontWeight: 500, opacity: 0.85 }}>{axis}:</span>
      <span>{label}</span>
    </span>
  );
}

function MediaBadge({ mediaType, solid }: { mediaType: MediaType; solid?: boolean }) {
  const ms = MEDIA_STYLE[mediaType];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 10px",
        borderRadius: 999,
        fontSize: 12,
        lineHeight: 1.3,
        fontWeight: 700,
        letterSpacing: 0.2,
        whiteSpace: "nowrap",
        color: solid ? "#ffffff" : ms.color,
        background: solid ? ms.color : ms.bg,
        border: `1px solid ${solid ? ms.color : ms.border}`,
        boxShadow: solid ? "0 1px 4px rgba(0,0,0,0.45)" : "none",
      }}
    >
      {ms.short}
    </span>
  );
}

function CommentatorCard({
  c,
  fp,
  selected,
  onInspect,
}: {
  c: Commentator;
  fp: FundingProfile;
  selected: boolean;
  onInspect: () => void;
}) {
  const theme = useGrokTheme();
  const [imgErr, setImgErr] = useState(false);
  const ts = LEVEL_STYLE[fp.transparency];
  const inf = LEVEL_STYLE[fp.influence];
  const ms = MEDIA_STYLE[fp.mediaType];

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        borderRadius: 14,
        overflow: "hidden",
        border: selected ? `2px solid ${ms.color}` : `1px solid ${theme.border.subtle}`,
        background: theme.bg.base,
        boxShadow: selected ? `0 0 0 3px ${ms.bg}` : "none",
      }}
    >
      {/* 1. Accented professional portrait photo first; top bar split: left = Transparency, right = Influence */}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: 220,
          background: theme.fill.secondary,
          overflow: "hidden",
        }}
      >
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, display: "flex", zIndex: 2 }}>
          <div style={{ flex: 1, background: ts.color }} title={"Transparency: " + fp.transparencyLabel} />
          <div style={{ flex: 1, background: inf.color }} title={"Influence: " + fp.influenceLabel} />
        </div>
        {fp.photoUrl && !imgErr ? (
          <img
            src={fp.photoUrl}
            alt={c.name}
            onError={() => setImgErr(true)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "center 18%",
              display: "block",
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: `linear-gradient(135deg, ${ms.bg}, ${theme.fill.secondary})`,
              fontSize: 44,
              fontWeight: 700,
              color: theme.text.primary,
              letterSpacing: 1,
            }}
          >
            {fp.initials}
          </div>
        )}
        {/* Independent vs Mainstream corner tag */}
        <div style={{ position: "absolute", top: 16, right: 12, zIndex: 3 }}>
          <MediaBadge mediaType={fp.mediaType} solid />
        </div>
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(to top, rgba(10,12,16,0.88) 0%, rgba(10,12,16,0.32) 45%, rgba(10,12,16,0) 100%)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            padding: "12px 14px",
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 700, color: "#ffffff", lineHeight: 1.2 }}>
            {c.name}
          </div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.86)", marginTop: 2 }}>
            {c.outlet}
          </div>
        </div>
      </div>

      {/* Card Body */}
      <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
        {/* 2. Media type + two funding indicators: Transparency and Influence */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          <MediaBadge mediaType={fp.mediaType} />
          <AxisBadge axis="Transparency" label={fp.transparencyLabel} level={fp.transparency} />
          <AxisBadge axis="Influence" label={fp.influenceLabel} level={fp.influence} />
        </div>

        {/* 3. Short neutral bio */}
        <div style={{ fontSize: 13, lineHeight: 1.45, color: theme.text.primary }}>
          {fp.bio}
        </div>
        {/* 4. YouTube / streaming / show links */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {fp.links.map((lk) => (
            <a
              key={lk.url}
              href={lk.url}
              target="_blank"
              rel="noreferrer"
              style={{
                fontSize: 11.5,
                fontWeight: 600,
                padding: "4px 9px",
                borderRadius: 6,
                textDecoration: "none",
                color: theme.text.accent,
                background: theme.fill.secondary,
                border: `1px solid ${theme.border.subtle}`,
              }}
            >
              {lk.label} ↗
            </a>
          ))}
        </div>

        {/* 5. Funding coverage section */}
        <div
          style={{
            padding: "9px 10px",
            borderRadius: 9,
            background: theme.fill.secondary,
            border: `1px solid ${theme.border.subtle}`,
            display: "flex",
            flexDirection: "column",
            gap: 6,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, color: theme.text.secondary }}>
            Funding & Ownership · {fp.parentOrModel}
          </div>
          <div style={{ fontSize: 12.2, lineHeight: 1.42, color: theme.text.primary }}>
            {fp.fundingSummary}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 2 }}>
            {fp.receipts.map((rc) => (
              <div key={rc.url + rc.label} style={{ fontSize: 11.8, lineHeight: 1.38, color: theme.text.secondary }}>
                <strong style={{ color: theme.text.primary }}>{rc.label}:</strong> {rc.detail}{" "}
                <a href={rc.url} target="_blank" rel="noreferrer" style={{ color: theme.text.accent, fontWeight: 600 }}>
                  {rc.outlet} ↗
                </a>
              </div>
            ))}
          </div>
        </div>

        {/* Footer button to inspect 12-pillar thumbprint */}
        <div style={{ marginTop: "auto", paddingTop: 4 }}>
          <button
            type="button"
            onClick={onInspect}
            style={{
              width: "100%",
              padding: "8px 10px",
              borderRadius: 8,
              border: `1px solid ${selected ? ms.color : theme.border.subtle}`,
              background: selected ? ms.bg : "transparent",
              color: selected ? ms.color : theme.text.primary,
              fontSize: 12.5,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {selected ? "Selected in 12-Pillar Thumbprint ↓" : `Inspect 12-Pillar Thumbprint (${c.role === "anchor" ? "Anchor" : scoredCount(c) + "/12"}) ↓`}
          </button>
        </div>
      </div>
    </div>
  );
}


function HostChip({
  hostId,
  selected,
  onOpen,
}: {
  hostId: string;
  selected: boolean;
  onOpen: () => void;
}) {
  const theme = useGrokTheme();
  const [imgErr, setImgErr] = useState(false);
  const h = byId(hostId);
  const fp = FUNDING_PROFILES[hostId];
  const ts = LEVEL_STYLE[fp.transparency];
  const inf = LEVEL_STYLE[fp.influence];
  return (
    <button
      type="button"
      onClick={onOpen}
      title={"Open " + h.name + "'s profile and 12-pillar thumbprint"}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        width: "100%",
        textAlign: "left",
        padding: "7px 9px",
        borderRadius: 10,
        cursor: "pointer",
        border: selected ? `2px solid ${theme.border.focus}` : `1px solid ${theme.border.subtle}`,
        background: theme.bg.base,
      }}
    >
      <div style={{ width: 42, height: 42, borderRadius: 999, overflow: "hidden", flexShrink: 0, background: theme.fill.secondary, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700, color: theme.text.primary }}>
        {fp.photoUrl && !imgErr ? (
          <img src={fp.photoUrl} alt={h.name} onError={() => setImgErr(true)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center 18%", display: "block" }} />
        ) : (
          fp.initials
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.primary }}>{h.name} <span style={{ fontWeight: 500, color: theme.text.accent }}>→</span></div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "1px 7px", borderRadius: 999, fontSize: 10.5, fontWeight: 600, color: ts.color, background: ts.bg, border: `1px solid ${ts.border}` }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: ts.color }} />{fp.transparencyLabel}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "1px 7px", borderRadius: 999, fontSize: 10.5, fontWeight: 600, color: inf.color, background: inf.bg, border: `1px solid ${inf.border}` }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: inf.color }} />{fp.influenceLabel}
          </span>
        </div>
      </div>
    </button>
  );
}

function ShowCard({
  show,
  selectedHostId,
  onOpenHost,
  onOpenShowThumbprint,
}: {
  show: Show;
  selectedHostId: string;
  onOpenHost: (id: string) => void;
  onOpenShowThumbprint: () => void;
}) {
  const theme = useGrokTheme();
  const [imgErr, setImgErr] = useState(false);
  const fp = FUNDING_PROFILES[show.fpId];
  const ts = LEVEL_STYLE[fp.transparency];
  const inf = LEVEL_STYLE[fp.influence];
  const ms = MEDIA_STYLE[fp.mediaType];
  const img = show.imageUrl || fp.photoUrl;
  const isLogo = show.imageKind === "logo";
  const multi = show.hostIds.length > 1;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      <div style={{ display: "flex", flexDirection: "column", borderRadius: 14, overflow: "hidden", border: `1px solid ${ms.border}`, background: theme.bg.base }}>
        <div style={{ position: "relative", width: "100%", height: 190, background: isLogo ? "#ffffff" : theme.fill.secondary, overflow: "hidden" }}>
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, display: "flex", zIndex: 2 }}>
            <div style={{ flex: 1, background: ts.color }} />
            <div style={{ flex: 1, background: inf.color }} />
          </div>
          {img && !imgErr ? (
            <img
              src={img}
              alt={show.name}
              onError={() => setImgErr(true)}
              style={{ width: "100%", height: "100%", objectFit: isLogo ? "contain" : "cover", objectPosition: "center 18%", padding: isLogo ? 28 : 0, display: "block" }}
            />
          ) : (
            <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: `linear-gradient(135deg, ${ms.bg}, ${theme.fill.secondary})`, fontSize: 40, fontWeight: 700, color: theme.text.primary }}>{show.monogram}</div>
          )}
          <div style={{ position: "absolute", top: 16, right: 12, zIndex: 3 }}>
            <MediaBadge mediaType={fp.mediaType} solid />
          </div>
          <div style={{ position: "absolute", top: 16, left: 12, zIndex: 3, padding: "3px 9px", borderRadius: 999, fontSize: 11, fontWeight: 700, color: "#ffffff", background: "rgba(10,12,16,0.72)", border: "1px solid rgba(255,255,255,0.25)" }}>
            SHOW
          </div>
          {!isLogo ? (
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(10,12,16,0.88) 0%, rgba(10,12,16,0.32) 45%, rgba(10,12,16,0) 100%)", display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: "12px 14px" }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#ffffff", lineHeight: 1.2 }}>{show.name}</div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.86)", marginTop: 2 }}>{show.network}</div>
            </div>
          ) : null}
        </div>
        <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
          {isLogo ? (
            <div>
              <div style={{ fontSize: 18, fontWeight: 700, color: theme.text.primary, lineHeight: 1.2 }}>{show.name}</div>
              <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 2 }}>{show.network}</div>
            </div>
          ) : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
            <MediaBadge mediaType={fp.mediaType} />
            <AxisBadge axis="Transparency" label={fp.transparencyLabel} level={fp.transparency} />
            <AxisBadge axis="Influence" label={fp.influenceLabel} level={fp.influence} />
          </div>
          <div style={{ fontSize: 13, lineHeight: 1.45, color: theme.text.primary }}>{show.bio}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {show.links.map((lk) => (
              <a key={lk.url} href={lk.url} target="_blank" rel="noreferrer" style={{ fontSize: 11.5, fontWeight: 600, padding: "4px 9px", borderRadius: 6, textDecoration: "none", color: theme.text.accent, background: theme.fill.secondary, border: `1px solid ${theme.border.subtle}` }}>
                {lk.label} ↗
              </a>
            ))}
          </div>
          <div style={{ padding: "9px 10px", borderRadius: 9, background: theme.fill.secondary, border: `1px solid ${theme.border.subtle}`, display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, color: theme.text.secondary }}>Show Funding & Ownership · {fp.parentOrModel}</div>
            <div style={{ fontSize: 12.2, lineHeight: 1.42, color: theme.text.primary }}>{fp.fundingSummary}</div>
            {fp.receipts.map((rc) => (
              <div key={rc.url + rc.label} style={{ fontSize: 11.8, lineHeight: 1.38, color: theme.text.secondary }}>
                <strong style={{ color: theme.text.primary }}>{rc.label}:</strong> {rc.detail}{" "}
                <a href={rc.url} target="_blank" rel="noreferrer" style={{ color: theme.text.accent, fontWeight: 600 }}>{rc.outlet} ↗</a>
              </div>
            ))}
          </div>
          <button type="button" onClick={onOpenShowThumbprint} style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: `1px solid ${ms.color}`, background: ms.bg, color: ms.color, fontSize: 12.5, fontWeight: 700, cursor: "pointer" }}>
            Open Show Thumbprint ↓
          </button>
        </div>
      </div>

      {/* Branch: hosts nested under the show */}
      <div style={{ marginLeft: 22, paddingLeft: 16, borderLeft: `2px solid ${ms.color}`, paddingTop: 10, display: "flex", flexDirection: "column", gap: 7 }}>
        <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, color: ms.color }}>
          {multi ? `Hosts on this show (${show.hostIds.length}) — click to open profile` : "Host — click to open profile"}
        </div>
        {show.hostIds.map((hid) => (
          <div key={hid} style={{ position: "relative" }}>
            <div style={{ position: "absolute", left: -16, top: 26, width: 14, height: 2, background: ms.color }} />
            <HostChip hostId={hid} selected={selectedHostId === hid} onOpen={() => onOpenHost(hid)} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const theme = useGrokTheme();
  const [transFilter, setTransFilter] = useState<string>("all");
  const [infFilter, setInfFilter] = useState<string>("all");
  const [ownerFilter, setOwnerFilter] = useState<string>("all");
  const [viewMode, setViewMode] = useState<string>("shows");
  const [sortBy, setSortBy] = useState<string>("risk");
  const [primaryId, setPrimaryId] = useState<string>("pool");
  const [compareOn, setCompareOn] = useState<boolean>(false);
  const [otherId, setOtherId] = useState<string>("hasan");
  const [traceMode, setTraceMode] = useState<string>("second");
  const [pillarId, setPillarId] = useState<PillarId>("foreign");

  const a = byId(primaryId);
  const b = byId(otherId);
  const fpA = FUNDING_PROFILES[a.id];
  const c0 = theme.dataviz.categorical[0];
  const c1 = theme.dataviz.categorical[1];
  const c2 = theme.dataviz.categorical[2];

  const countTrans = (lv: Level) => HOSTS.filter((c) => FUNDING_PROFILES[c.id].transparency === lv).length;
  const countInf = (lv: Level) => HOSTS.filter((c) => FUNDING_PROFILES[c.id].influence === lv).length;
  const countMedia = (m: MediaType) => HOSTS.filter((c) => FUNDING_PROFILES[c.id].mediaType === m).length;

  const visibleShows = SHOWS.filter((sh) => {
    const fp = FUNDING_PROFILES[sh.fpId];
    if (transFilter !== "all" && fp.transparency !== transFilter) return false;
    if (infFilter !== "all" && fp.influence !== infFilter) return false;
    if (ownerFilter !== "all" && fp.mediaType !== ownerFilter) return false;
    return true;
  }).sort((x, y) => {
    const fx = FUNDING_PROFILES[x.fpId];
    const fy = FUNDING_PROFILES[y.fpId];
    if (sortBy === "risk") return LEVEL_ORDER[fx.influence] - LEVEL_ORDER[fy.influence] || LEVEL_ORDER[fx.transparency] - LEVEL_ORDER[fy.transparency] || x.name.localeCompare(y.name);
    if (sortBy === "clean") return LEVEL_ORDER[fy.influence] - LEVEL_ORDER[fx.influence] || LEVEL_ORDER[fy.transparency] - LEVEL_ORDER[fx.transparency] || x.name.localeCompare(y.name);
    return x.name.localeCompare(y.name);
  });

  const visibleCards = HOSTS.filter((c) => {
    const fp = FUNDING_PROFILES[c.id];
    if (transFilter !== "all" && fp.transparency !== transFilter) return false;
    if (infFilter !== "all" && fp.influence !== infFilter) return false;
    if (ownerFilter !== "all" && fp.mediaType !== ownerFilter) return false;
    return true;
  }).sort((x, y) => {
    const fx = FUNDING_PROFILES[x.id];
    const fy = FUNDING_PROFILES[y.id];
    if (sortBy === "risk") return LEVEL_ORDER[fx.influence] - LEVEL_ORDER[fy.influence] || LEVEL_ORDER[fx.transparency] - LEVEL_ORDER[fy.transparency] || x.name.localeCompare(y.name);
    if (sortBy === "clean") return LEVEL_ORDER[fy.influence] - LEVEL_ORDER[fx.influence] || LEVEL_ORDER[fy.transparency] - LEVEL_ORDER[fx.transparency] || x.name.localeCompare(y.name);
    return x.name.localeCompare(y.name);
  });

  const thumbprintChoices: { value: string; label: string }[] = [
    { value: "tyt", label: "Show · The Young Turks (network-level)" },
    ...GROUPS.flatMap((g) => HOSTS.filter((c) => c.group === g).map((c) => ({ value: c.id, label: g + " · " + c.name }))),
  ];
  const options = thumbprintChoices;
  const earlierScores: Scores = a.second.kind === "shift" ? a.second.a : {};
  const showSecond = !compareOn && traceMode === "second" && a.second.kind === "shift";

  const radarTraces = compareOn
    ? [
        { label: a.name, scores: a.scores, color: c0 },
        { label: b.name, scores: b.scores, color: c1 },
      ]
    : showSecond
      ? [
          { label: a.second.kind === "shift" ? a.second.aLabel : "", scores: earlierScores, color: c2, dashed: true },
          { label: "Current", scores: a.scores, color: c0 },
        ]
      : [{ label: a.name, scores: a.scores, color: c0 }];

  const legend = compareOn
    ? [{ label: a.name, color: c0 }, { label: b.name, color: c1 }]
    : showSecond
      ? [{ label: (a.second.kind === "shift" ? a.second.aLabel : "") + " (dashed)", color: c2, dashed: true, hollow: true }, { label: a.name + " — current documented positions", color: c0 }]
      : [{ label: a.name + " — current documented positions", color: c0 }];

  const pillar = PILLARS.find((p) => p.id === pillarId) ?? PILLARS[0];
  const evA = a.evidence[pillarId] ?? [];
  const evB = b.evidence[pillarId] ?? [];

  return (
    <Page
      width="wide"
      title="Throughline Commentator Prototype: Funding Independence & 12-Pillar Thumbprints"
      summary="Shows and their hosts, organized first by two separate funding indicators — Transparency (can you see where the money comes from?) and Influence / Capture Risk (is there a documented conflict?) — plus an Independent vs. Mainstream tag, verified portraits, short neutral bios, show links, and sourced funding coverage. Their full 12-pillar Issue Alignment thumbprints and sourced drill-downs sit directly below."
    >
      <TableOfContents
        items={[
          { label: "Show directory & host profiles", id: "cards" },
          { label: "12-pillar issue alignment thumbprint", id: "compare" },
          { label: "Second trace prototype", id: "second" },
          { label: "Sourced issue drill-down", id: "drill" },
          { label: "All hosts at a glance", id: "glance" },
          { label: "Scoring rubric & methodology", id: "method" },
        ]}
      />

      <Section heading="Show Directory & Host Profiles" id="cards" caption="Each card shows two separate funding indicators — Transparency and Influence / Capture Risk — plus an Independent (teal) or Mainstream (violet) tag. Click any summary tile to filter, or click any commentator card to inspect its 12-pillar Issue Alignment thumbprint below.">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginBottom: 12 }}>
          <Segmented
            value={viewMode}
            onChange={(v: string) => setViewMode(v)}
            options={[
              { value: "shows", label: `Show Directory (${SHOWS.length} shows)` },
              { value: "hosts", label: `Individual Hosts (${HOSTS.length})` },
            ]}
          />
          <span style={{ fontSize: 12, color: theme.text.secondary }}>
            {viewMode === "shows" ? "Each show branches down to its hosts. Click a host to open that person's profile and 12-pillar thumbprint." : "Every host as an individual card. Click a card to open its 12-pillar thumbprint."}
          </span>
        </div>
        <Grid columns={2}>
          <div style={{ padding: 12, borderRadius: 12, border: `1px solid ${theme.border.subtle}`, background: theme.bg.base }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.primary, marginBottom: 8 }}>Axis 1 · Transparency — can you see where the money comes from?</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {(["low", "mid", "high"] as Level[]).map((lv) => {
                const st = LEVEL_STYLE[lv];
                const label = lv === "low" ? "Clean & Transparent / Publicly Owned" : lv === "mid" ? "Partially Transparent" : "Undisclosed Funding";
                const active = transFilter === lv;
                return (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setTransFilter(active ? "all" : lv)}
                    style={{ textAlign: "left", padding: "8px 10px", borderRadius: 9, border: active ? `2px solid ${st.color}` : `1px solid ${st.border}`, background: st.bg, cursor: "pointer" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: st.color }}>{label}</span>
                      <span style={{ fontSize: 18, fontWeight: 800, color: st.color }}>{countTrans(lv)}</span>
                    </div>
                    <div style={{ fontSize: 11.5, lineHeight: 1.4, color: theme.text.secondary, marginTop: 2 }}>{TRANSPARENCY_DESC[lv]}</div>
                  </button>
                );
              })}
            </div>
          </div>
          <div style={{ padding: 12, borderRadius: 12, border: `1px solid ${theme.border.subtle}`, background: theme.bg.base }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.primary, marginBottom: 8 }}>Axis 2 · Influence / Capture Risk — did the money create a documented conflict?</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {(["low", "mid", "high"] as Level[]).map((lv) => {
                const st = LEVEL_STYLE[lv];
                const label = lv === "low" ? "No Documented Conflict" : lv === "mid" ? "Corporate / Backer Ties · Mixed Influence Risk" : "Documented Conflict";
                const active = infFilter === lv;
                return (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setInfFilter(active ? "all" : lv)}
                    style={{ textAlign: "left", padding: "8px 10px", borderRadius: 9, border: active ? `2px solid ${st.color}` : `1px solid ${st.border}`, background: st.bg, cursor: "pointer" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: st.color }}>{label}</span>
                      <span style={{ fontSize: 18, fontWeight: 800, color: st.color }}>{countInf(lv)}</span>
                    </div>
                    <div style={{ fontSize: 11.5, lineHeight: 1.4, color: theme.text.secondary, marginTop: 2 }}>{INFLUENCE_DESC[lv]}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </Grid>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", marginTop: 14, marginBottom: 8 }}>
          <Select
            label="Transparency"
            value={transFilter}
            onChange={(v: string) => setTransFilter(v)}
            options={[
              { value: "all", label: `All (${HOSTS.length})` },
              { value: "low", label: `Clean & Transparent / Publicly Owned (${countTrans("low")})` },
              { value: "mid", label: `Partially Transparent (${countTrans("mid")})` },
              { value: "high", label: `Undisclosed Funding (${countTrans("high")})` },
            ]}
          />
          <Select
            label="Influence / Capture Risk"
            value={infFilter}
            onChange={(v: string) => setInfFilter(v)}
            options={[
              { value: "all", label: `All (${HOSTS.length})` },
              { value: "low", label: `No Documented Conflict (${countInf("low")})` },
              { value: "mid", label: `Corporate / Backer Ties · Mixed (${countInf("mid")})` },
              { value: "high", label: `Documented Conflict (${countInf("high")})` },
            ]}
          />
          <Segmented
            value={ownerFilter}
            onChange={(v: string) => setOwnerFilter(v)}
            options={[
              { value: "all", label: "All Media" },
              { value: "Independent", label: `Independent (${countMedia("Independent")})` },
              { value: "Mainstream / Corporate", label: `Mainstream (${countMedia("Mainstream / Corporate")})` },
            ]}
          />
          <Select
            label="Sort"
            value={sortBy}
            onChange={(v: string) => setSortBy(v)}
            options={[
              { value: "risk", label: "Highest Influence Risk First" },
              { value: "clean", label: "Lowest Influence Risk First" },
              { value: "alpha", label: "Alphabetical (A → Z)" },
            ]}
          />
        </div>
        <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 12 }}>
          {`${viewMode === "shows" ? `Showing ${visibleShows.length} of ${SHOWS.length} shows.` : `Showing ${visibleCards.length} of ${HOSTS.length} hosts.`} On each portrait, the left half of the top bar is Transparency and the right half is Influence.`}
        </div>

        {viewMode === "shows" ? (
          <Grid columns={3}>
            {visibleShows.map((sh) => (
              <ShowCard
                key={sh.id}
                show={sh}
                selectedHostId={primaryId}
                onOpenHost={(id: string) => setPrimaryId(id)}
                onOpenShowThumbprint={() => setPrimaryId(sh.thumbprintId)}
              />
            ))}
          </Grid>
        ) : (
          <Grid columns={3}>
            {visibleCards.map((c) => (
              <CommentatorCard
                key={c.id}
                c={c}
                fp={FUNDING_PROFILES[c.id]}
                selected={primaryId === c.id}
                onInspect={() => setPrimaryId(c.id)}
              />
            ))}
          </Grid>
        )}
      </Section>

      <Section heading="Secondary Section: 12-Pillar Issue Alignment Thumbprint" id="compare" caption="Each pillar runs 0–100 between the two descriptive poles used in Throughline's quiz; 50 is the middle of the scale. Straight-news anchors are unscored on personal stance by design.">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>
          <Select label="Commentator" options={options} value={primaryId} onChange={(v: string) => setPrimaryId(v)} />
          <Toggle label="Compare side by side" value={compareOn} onChange={(v: boolean) => setCompareOn(v)} />
          {compareOn ? <Select label="Compare with" options={options} value={otherId} onChange={(v: string) => setOtherId(v)} /> : null}
          {!compareOn && a.second.kind === "shift" ? (
            <Segmented
              options={[{ value: "current", label: "Current only" }, { value: "second", label: "With second trace" }]}
              value={traceMode}
              onChange={(v: string) => setTraceMode(v)}
            />
          ) : null}
        </div>

        <Callout lead={`${a.name} · ${MEDIA_STYLE[fpA.mediaType].short} · Transparency: ${fpA.transparencyLabel} · Influence: ${fpA.influenceLabel} · ${fpA.parentOrModel}.`}>
          {fpA.fundingSummary}
        </Callout>

        <Grid columns={2}>
          <Section heading={compareOn ? a.name + " vs. " + b.name : a.name}>
            <Radar traces={radarTraces} />
            <LegendRow items={legend} />
          </Section>
          <Section heading="Pillar by pillar" caption="Click a row to open its sources below. The tick marks the middle of the scale (50).">
            {PILLARS.map((p) => {
              const marks: Mark[] = [];
              if (compareOn) {
                if (a.scores[p.id] != null) marks.push({ value: a.scores[p.id] as number, color: c0, label: a.name });
                if (b.scores[p.id] != null) marks.push({ value: b.scores[p.id] as number, color: c1, hollow: true, label: b.name });
              } else {
                if (showSecond && earlierScores[p.id] != null) marks.push({ value: earlierScores[p.id] as number, color: c2, hollow: true, label: "Earlier" });
                if (a.scores[p.id] != null) marks.push({ value: a.scores[p.id] as number, color: c0, label: a.name });
              }
              const emptyNote = a.role === "anchor" && (!compareOn || b.role === "anchor") ? ANCHOR_NOTE : "No citable position found in this pass";
              return <SpectrumRow key={p.id} pillar={p} marks={marks} selected={pillarId === p.id} onClick={() => setPillarId(p.id)} emptyNote={emptyNote} />;
            })}
          </Section>
        </Grid>

        <Text>
          {a.name + " (" + a.outlet + ", " + a.group + "): " + (a.role === "anchor" ? "straight-news anchor — no personal stance scored." : scoredCount(a) + " of 12 pillars have a cited position in this pass.")}
          {a.caveat ? " " + a.caveat : ""}
        </Text>
        {compareOn ? (
          <Text>
            {b.name + " (" + b.outlet + ", " + b.group + "): " + (b.role === "anchor" ? "straight-news anchor — no personal stance scored." : scoredCount(b) + " of 12 pillars have a cited position in this pass.")}
            {b.caveat ? " " + b.caveat : ""}
          </Text>
        ) : null}
      </Section>

      <Section heading="Second trace prototype" id="second" caption={"Showing the second-trace model for " + a.name + "."}>
        {a.second.kind === "shift" ? (
          <>
            <Text>{a.second.note}</Text>
            {Object.keys(a.second.a).length > 0 || Object.keys(a.second.b).length > 0 ? (
              <Table
                columns={["Pillar", a.second.aLabel, a.second.bLabel, "Current trace"]}
                rows={PILLARS.filter((p) => a.second.kind === "shift" && (a.second.a[p.id] != null || a.second.b[p.id] != null || (a.role === "opinion-host-cable" && a.scores[p.id] != null))).map((p) => {
                  const s = a.second as { a: Scores; b: Scores };
                  const f = (v: number | undefined) => (v == null ? "—" : v + " · " + framing(p.id, v));
                  return [p.name, f(s.a[p.id]), f(s.b[p.id]), f(a.scores[p.id])];
                })}
              />
            ) : null}
            {a.second.sources.length > 0 ? <SourceList items={a.second.sources} /> : null}
          </>
        ) : (
          <>
            <Callout lead="Coverage & Framing model.">{a.second.note}</Callout>
            <Table
              columns={["Topic", "Coverage / framing documented by outside reporting", "Source"]}
              rows={a.second.items.map((it) => [
                it.topic,
                it.detail + " (" + it.date + ")",
                <a key={it.url} href={it.url} target="_blank" rel="noreferrer" style={{ color: theme.text.accent }}>{it.outlet}</a>,
              ])}
            />
          </>
        )}
      </Section>

      <Section heading="Sourced issue drill-down" id="drill" caption="Pick a pillar here or click a row above.">
        <Select label="Pillar" options={PILLARS.map((p) => ({ value: p.id, label: p.name }))} value={pillarId} onChange={(v: string) => setPillarId(v as PillarId)} />
        <Grid columns={2}>
          <Section heading={a.name + " · " + pillar.name}>
            {a.scores[pillarId] != null ? (
              <Text>{"Illustrative score " + a.scores[pillarId] + " — " + framing(pillarId, a.scores[pillarId] as number) + "."}</Text>
            ) : (
              <Text>{a.role === "anchor" ? ANCHOR_NOTE + "." : "No citable position found in this pass."}</Text>
            )}
            {evA.length > 0 ? <SourceList items={evA} /> : null}
          </Section>
          {compareOn ? (
            <Section heading={b.name + " · " + pillar.name}>
              {b.scores[pillarId] != null ? (
                <Text>{"Illustrative score " + b.scores[pillarId] + " — " + framing(pillarId, b.scores[pillarId] as number) + "."}</Text>
              ) : (
                <Text>{b.role === "anchor" ? ANCHOR_NOTE + "." : "No citable position found in this pass."}</Text>
              )}
              {evB.length > 0 ? <SourceList items={evB} /> : null}
            </Section>
          ) : null}
        </Grid>
      </Section>

      <Section heading="All hosts at a glance" id="glance" caption="Media type, Transparency, Influence / Capture Risk, ownership model, and illustrative 12-pillar prototype scores.">
        <Table
          columns={["Commentator", "Media Type", "Transparency", "Influence / Capture Risk", "Ownership / Parent", ...PILLARS.map((p) => p.short)]}
          rows={HOSTS.map((c) => {
            const fp = FUNDING_PROFILES[c.id];
            return [
              c.name,
              MEDIA_STYLE[fp.mediaType].short,
              fp.transparencyLabel,
              fp.influenceLabel,
              fp.parentOrModel,
              ...PILLARS.map((p) => (c.scores[p.id] != null ? String(c.scores[p.id]) : "—")),
            ];
          })}
          align={["start", "start", "start", "start", "start", ...PILLARS.map(() => "end" as const)]}
        />
      </Section>

      <Section heading="Scoring rubric & methodology" id="method">
        <BulletList
          items={[
            "Axis 1 — Transparency asks whether you can see where the money comes from. Clean & Transparent: direct viewer subscriptions, memberships, or Patreon. Publicly Owned: employed by a publicly traded company whose ownership is publicly disclosed (Fox Corporation, Warner Bros. Discovery, Versant). Partially Transparent: private investors or venture backers, undisclosed sponsor terms, or licensing deals whose terms are not public. Undisclosed Funding: outside funding was hidden and became known only through legal filings or investigations.",
            "Axis 2 — Influence / Capture Risk asks whether the money created a documented conflict. No Documented Conflict: direct audience-funded, no corporate parent, no documented funder-driven conflict. Corporate / Backer Ties: salaried by a corporate network parent or backed by major private investors. Mixed Influence Risk: unresolved or disputed sponsor scrutiny. Documented Conflict: a verified indictment or legal filing ties covert outside funding directly to show content.",
            "The two axes are scored separately, so a card can show different colors on each. A salaried host at a publicly traded network can be transparent about who pays them while still carrying corporate ties; a hidden funder can make both indicators show a documented problem.",
            "Media type is shown separately in teal (Independent) or violet (Mainstream), which do not overlap with the funding indicator colors.",
            "Neutrality & Legal Defensibility: Throughline does not apply partisan identity labels or defamatory labels to living people. Every card leads with verifiable ownership, primary-source links, and a 12-pillar descriptive policy thumbprint.",
          ]}
        />
        <NumberedList
          items={[
            { text: "Straight-news anchors vs. opinion hosts.", items: ["Opinion hosts state positions, so they can get a 12-pillar stance trace with sources.", "Straight-news anchors (Tapper, Collins) rarely state personal positions. Forcing a score would invent one. The alternative is a Coverage & Framing model.", "Cable opinion hosts (Scarborough, The Five panel) carry both a corporate ownership flag and a 12-pillar stance trace."] },
            { text: "What the second trace measures.", items: ["Shift over time (earlier vs. recent positions) works where a change is documented, as with Kasparian, Pool, Maher on immigration, Harold Ford Jr., and Scarborough.", "For politicians the second trace is the voting record; for commentators it tracks documented shifts over time or coverage framing."] },
          ]}
        />
        <Section heading="Primary funding & background references">
          <LinkCards
            links={[
              { title: "U.S. Dept. of Justice — Tenet Media Indictment", href: "https://www.justice.gov/archives/opa/pr/two-rt-employees-indicted-covertly-funding-and-directing-us-company-published-thousands-videos" },
              { title: "CNN — Tenet Media & Creator Payments", href: "https://www.cnn.com/2024/09/04/politics/doj-alleges-russia-funded-company-linked-social-media-stars" },
              { title: "Yahoo News — Goliath Ventures Receiver Subpoenas", href: "https://www.yahoo.com/news/articles/receiver-issues-subpoenas-individuals-charities-235032785.html" },
              { title: "TheWrap — TYT $20M Venture Round (WndrCo)", href: "https://www.thewrap.com/jeffrey-katzenbergs-wndrco-helps-the-young-turks-raise-20-million-in-funding/" },
              { title: "Versant Media Group (MS NOW / former MSNBC)", href: "https://en.wikipedia.org/wiki/Versant" },
              { title: "Fox Corporation — Ownership & Structure", href: "https://en.wikipedia.org/wiki/Fox_Corporation" },
            ]}
          />
        </Section>
      </Section>
    </Page>
  );
}
