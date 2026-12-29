export type GuideSection = {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
};

export type GuideFaq = {
  q: string;
  plain: string;
};

export type GuideHowToStep = {
  name: string;
  text: string;
};

export type GuidePage = {
  slug: string;
  title: string;
  h1: string;
  description: string;
  summary: string;
  sections: GuideSection[];
  faqs: GuideFaq[];
  howTo?: {
    name: string;
    description: string;
    steps: GuideHowToStep[];
  };
  relatedTools: string[];
  relatedGuides: string[];
};

export const GUIDE_PAGES: GuidePage[] = [
  {
    slug: "fair-odds",
    title: "Fair odds from model probabilities",
    h1: "How fair odds work in football research",
    description:
      "Learn how BeyondxG turns model probabilities into fair decimal odds and compares them with bookmaker prices. Research framing only - not betting advice.",
    summary:
      "Fair odds are the decimal price implied by a probability. When you research fixtures, comparing fair odds to a bookmaker price is a clearer step than following a tipster pick list.",
    sections: [
      {
        heading: "What fair odds mean",
        paragraphs: [
          "If a model estimates a 40% chance of an outcome, the fair decimal price is 1 ÷ 0.40 = 2.50. That price is not a tip. It is a translation of a probability into the same units bookmakers use.",
          "Bookmaker odds usually include margin. That means the implied probabilities across a full market often sum to more than 100%. Fair odds from a coherent model should sum closer to 100% before any staking conversation begins.",
        ],
      },
      {
        heading: "Why researchers compare model and book",
        paragraphs: [
          "A model probability alone does not tell you whether a price is interesting. A 55% home win can still look expensive if the book only offers 1.60. The same 55% can look informative if the book offers 2.05.",
          "BeyondxG frames that comparison as research: fair odds, edge language, and triage labels such as Flag / Watch / Pass. Those labels organise attention. They are not instructions to wager.",
        ],
        bullets: [
          "Fair odds = 1 ÷ model probability",
          "Implied probability from a book = 1 ÷ decimal odds",
          "Informational edge ≈ probability × odds − 1",
        ],
      },
      {
        heading: "How BeyondxG keeps markets coherent",
        paragraphs: [
          "Related markets should share one score story. If 1X2, BTTS, and totals contradict each other, the research card becomes noise. BeyondxG derives market probabilities from one distribution so fair odds stay internally consistent.",
          "Coefficients and calibration knobs stay private. What we publish are categories of inputs, outputs, and locked reliability metrics - not a claim that any line will beat a market sample after sample.",
        ],
      },
      {
        heading: "Limitations you should keep visible",
        paragraphs: [
          "Probabilities are estimates. Lineups change, red cards reshape games, and markets can be more informed than a single model. A larger model edge can also mean larger disagreement rather than a safer opportunity.",
          "Always read fair-odds tools next to the disclaimer: entertainment and research only, 18+, and you can lose money.",
        ],
      },
    ],
    faqs: [
      {
        q: "Are fair odds the same as best available odds?",
        plain:
          "No. Fair odds come from a model probability. Best available odds are the highest bookmaker price you can find. Comparing them is a research step, not a tip.",
      },
      {
        q: "Does a positive edge mean I should bet?",
        plain:
          "No. BeyondxG edge language is informational. It does not consider bankroll, risk tolerance, limits, or whether the model is wrong on that match.",
      },
      {
        q: "Can I calculate fair odds myself?",
        plain:
          "Yes. Use fair odds = 1 ÷ probability, or try the free calculators on BeyondxG tools pages for Poisson, implied probability, and expected value illustrations.",
      },
    ],
    howTo: {
      name: "How to turn a model probability into fair odds",
      description:
        "A short research workflow for converting a probability into fair decimal odds and comparing it with a bookmaker price.",
      steps: [
        {
          name: "Start with a probability",
          text: "Take a model probability for one clearly defined outcome, such as home win or over 2.5 goals.",
        },
        {
          name: "Convert to fair odds",
          text: "Compute fair odds as 1 divided by the probability. Example: 0.50 becomes 2.00.",
        },
        {
          name: "Read the book price",
          text: "Convert the bookmaker decimal odds to implied probability with 1 ÷ odds so both sides use the same language.",
        },
        {
          name: "Compare without staking theatre",
          text: "Note whether the book price is higher than fair odds. Treat any edge figure as research context, not a bet instruction.",
        },
      ],
    },
    relatedTools: ["implied-probability", "expected-value", "poisson-xg"],
    relatedGuides: ["expected-goals", "value-opportunities"],
  },
  {
    slug: "expected-goals",
    title: "Expected goals (xG) and match probabilities",
    h1: "Expected goals models for football match probabilities",
    description:
      "How expected goals feed score distributions, 1X2, BTTS, and totals. Includes a free xG calculator for research, not live tips.",
    summary:
      "Expected goals summarise chance quality. Turning those estimates into 1X2, BTTS, and totals still requires a score distribution and honest limitations.",
    sections: [
      {
        heading: "What xG is trying to measure",
        paragraphs: [
          "Expected goals style metrics estimate how many goals a team might have scored from the quality of chances created, not only from the ball hitting the net. Over time that can be a stabler read of strength than raw goals alone.",
          "BeyondxG uses xG-style context where available alongside form, lineups, weather, and competition strength. The product then expands into market probabilities for research.",
        ],
      },
      {
        heading: "From two scoring rates to a score matrix",
        paragraphs: [
          "A common teaching model treats each team's goals as a count process around an expected scoring rate. Independent Poisson assumptions are a simplification, but they make the maths inspectable: every scoreline gets a probability, and markets are sums of those scorelines.",
          "That is why a free Poisson calculator is useful literacy even when the live BeyondxG card uses richer league models. The calculator shows the shape of the idea. The product applies league-native pipelines behind login.",
        ],
      },
      {
        heading: "Markets that should agree with each other",
        paragraphs: [
          "Once you have a score matrix, home win, draw, away win, both teams to score, and over/under lines are different slices of the same story. If those slices fight each other, the research workflow is broken.",
          "BeyondxG emphasises one coherent score story so fair odds across related markets remain comparable.",
        ],
        bullets: [
          "1X2 from all scorelines grouped by result",
          "BTTS from scorelines where both teams score at least once",
          "O/U from total goals across the matrix",
        ],
      },
      {
        heading: "What xG does not solve",
        paragraphs: [
          "xG does not remove variance. A side can deserve more goals and still lose. Early-season samples are noisy. Different providers define chance quality differently.",
          "Treat expected goals as one input class, then check methodology, sources, and locked reliability metrics before you trust any research card.",
        ],
      },
    ],
    faqs: [
      {
        q: "Is BeyondxG only an xG tipster?",
        plain:
          "No. BeyondxG is research software that combines multiple context layers into probabilities and fair-odds tools. It is not a tipster feed.",
      },
      {
        q: "Why show a simple Poisson calculator if the product model is richer?",
        plain:
          "The calculator teaches the probability math in public. Live league models stay behind beta access and are not reduced to a two-box toy.",
      },
      {
        q: "Do higher xG teams always win?",
        plain:
          "No. Chance quality improves the estimate of strength, but individual matches remain high variance.",
      },
      {
        q: "Is there a free expected goals calculator?",
        plain:
          "Yes. The public Poisson expected goals calculator turns two xG inputs into 1X2 probabilities and fair odds. It is teaching math, not live league model output.",
      },
    ],
    relatedTools: ["poisson-xg", "implied-probability"],
    relatedGuides: ["fair-odds", "btts-and-over-under"],
  },
  {
    slug: "value-opportunities",
    title: "Value Opportunities research framing",
    h1: "Value Opportunities vs tipster picks",
    description:
      "How BeyondxG Value Opportunities organise model edge, confidence, and triage language for football research without selling tipster certainty.",
    summary:
      "Value Opportunities are a research layer: confidence context, informational edge, and Flag / Watch / Pass triage - not guaranteed value and not stake orders.",
    sections: [
      {
        heading: "Research layer, not a lock list",
        paragraphs: [
          "Tipster products often lead with a pick and a confidence badge. BeyondxG leads with probabilities and then optionally surfaces Value Opportunities when model prices and book context diverge.",
          "The point is triage. Strong, moderate, weak, or none style confidence language helps you decide what deserves more reading time. It does not tell you what to stake.",
        ],
      },
      {
        heading: "What sits inside the layer",
        paragraphs: [
          "Publicly we describe categories: confidence tiers from locked evaluations, edge versus book when prices exist, fractional Kelly-style sizing language with caps, and Flag / Watch / Pass actions as filters.",
          "Exact thresholds stay private. Publishing every knob would invite people to treat the product as a mechanical printer of bets, which is the opposite of the research positioning.",
        ],
        bullets: [
          "Confidence context from historical evaluations",
          "Edge as informational disagreement with a book price",
          "Stake language without a command to wager",
        ],
      },
      {
        heading: "How this differs from tipsters",
        paragraphs: [
          "Tipsters sell selections. BeyondxG sells clearer model cards and compare tools. Accountability is framed through league reliability baselines on locked lines, not selective screenshots of winners.",
          "If you want a side-by-side table of that contrast, use the compare page. If you want the maths literacy behind edge, use the fair odds and expected value guides and tools.",
        ],
      },
    ],
    faqs: [
      {
        q: "Does Value Opportunities mean guaranteed value?",
        plain:
          "No. The name describes a research workflow. Edges can be wrong, books can be sharper, and past samples do not guarantee future results.",
      },
      {
        q: "Is Kelly staking advice?",
        plain:
          "No. BeyondxG may show Kelly-style sizing language as an educational scale. You decide whether any action is appropriate for your situation.",
      },
    ],
    relatedTools: ["expected-value", "implied-probability"],
    relatedGuides: ["fair-odds", "reading-model-reliability"],
  },
  {
    slug: "btts-and-over-under",
    title: "BTTS and over/under model probabilities",
    h1: "BTTS and over/under from one score story",
    description:
      "Why both teams to score and over/under 2.5 should come from the same football score distribution as 1X2 in a coherent research model.",
    summary:
      "BTTS and totals are not separate tip machines. In BeyondxG they are slices of one score matrix so related markets stay consistent.",
    sections: [
      {
        heading: "One matrix, many markets",
        paragraphs: [
          "A score distribution assigns probability to 0-0, 1-0, 1-1, 2-1, and so on. Over 2.5 is the sum of scorelines with three or more total goals. BTTS yes is the sum of scorelines where both teams score.",
          "If a product invents those markets independently, you can get incoherent research: a card that loves BTTS yes while also loving a 1-0 home win narrative with no away goal.",
        ],
      },
      {
        heading: "How researchers should read the card",
        paragraphs: [
          "Start with the score story and expected goals style estimates. Then check whether 1X2, BTTS, and totals agree with that story. Only after that does fair-odds compare against a book become useful.",
          "BeyondxG keeps that order intentional: coherent probabilities first, Value Opportunities second, tipster theatre never.",
        ],
      },
      {
        heading: "Reliability is market-specific",
        paragraphs: [
          "A model can be better calibrated on totals than on 1X2 in a given league sample. That is why BeyondxG publishes league reliability tables with separate columns for BTTS, O/U 2.5, 1X2, and double chance where baselines exist.",
          "Use those tables as research context, not as a promise that next weekend will match the historical hit rate.",
        ],
      },
    ],
    faqs: [
      {
        q: "Why do BTTS and O/U appear together in guides?",
        plain:
          "Because both are totals-adjacent markets that should inherit from the same score distribution as match odds.",
      },
      {
        q: "Does BeyondxG publish live BTTS tips?",
        plain:
          "No public tip pages. Homepage fixture teasers can show predicted xG and fair odds. Full value-board and predict tools stay behind invited sign-in. Public pages teach the research framing.",
      },
    ],
    relatedTools: ["poisson-xg", "expected-value"],
    relatedGuides: ["expected-goals", "reading-model-reliability"],
  },
  {
    slug: "reading-model-reliability",
    title: "How to read football model reliability",
    h1: "How to read model reliability metrics",
    description:
      "Hit rates, calibration, and sample size for locked league baselines. Research metrics you can inspect, not a betting P&L.",
    summary:
      "Reliability tables show how locked model lines behaved historically by league and market. They are research metrics with variance, not a profit ledger.",
    sections: [
      {
        heading: "What the landing table is measuring",
        paragraphs: [
          "BeyondxG publishes league-level hit rates for defined primary lines such as BTTS, over/under 2.5, 1X2, and double chance from locked baselines. The sample sizes matter as much as the percentages.",
          "These figures are not audited subscriber betting results. They are model reliability research. Past results are not indicative of future results.",
        ],
      },
      {
        heading: "Calibration versus hit rate",
        paragraphs: [
          "Hit rate asks how often a selection was correct under a rule. Calibration asks whether 30% forecasts win about 30% of the time. A model can look sharp on one metric and weak on the other.",
          "When you read the performance page, prefer leagues and markets with larger samples and clearer calibration gaps. Thin samples invite storytelling.",
        ],
      },
      {
        heading: "How to use reliability without overclaiming",
        paragraphs: [
          "Use reliability to decide where the research stack has more history, not to invent certainty. Pair it with methodology and sources so you know what went into the estimates.",
          "If a tipster shows only winners, ask for the full sample. BeyondxG's public posture is the opposite: locked baselines, explicit disclaimers, and no pick-of-the-day SEO pages.",
        ],
      },
    ],
    faqs: [
      {
        q: "Is a higher hit rate always better?",
        plain:
          "Not by itself. Market difficulty, selection rule, and sample size change how you should read a hit rate. Calibration and average predicted probability also matter.",
      },
      {
        q: "Where can I see the numbers?",
        plain:
          "On the BeyondxG home page reliability table and the public performance page. Methodology explains the research framing.",
      },
    ],
    relatedTools: ["expected-value"],
    relatedGuides: ["value-opportunities", "fair-odds"],
  },
];

export function getGuideBySlug(slug: string): GuidePage | undefined {
  return GUIDE_PAGES.find((guide) => guide.slug === slug);
}
