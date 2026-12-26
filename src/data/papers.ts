export interface PaperAuthor {
  name: string;
  self?: boolean;
  affiliation?: string;
  url?: string;
}

export interface Paper {
  slug: string;
  title: string;
  shortTitle: string;
  authors: PaperAuthor[];
  venue: string;
  venueBadge: string;
  year: number;
  date: string;
  doi?: string;
  doiUrl?: string;
  zenodoUrl?: string;
  arxivUrl?: string;
  pdfUrl?: string;
  codeUrl?: string;
  posterUrl?: string;
  keywords: string[];
  tldr: string;
  abstract: string;
  highlights: { label: string; title: string; detail: string }[];
  bibtex: string;
  featured?: boolean;
  /** Set true while a manuscript is under double-blind review to keep it hidden from public pages. */
  draft?: boolean;
}

export const papers: Paper[] = [
  {
    slug: 'layerwise-input-geometry',
    title: 'Layerwise Evolution of Input Geometry and Generative Behavior in Transformers',
    shortTitle: 'Layerwise Input Geometry in Transformers',
    authors: [
      {
        name: 'Enquan Zhang',
        self: true,
        affiliation: 'Beijing University of Posts and Telecommunications',
        url: 'https://orcid.org/0009-0003-6331-2378',
      },
    ],
    venue: 'Preprint · Zenodo v1.0 (CC-BY-4.0)',
    venueBadge: 'PREPRINT 2026',
    year: 2026,
    date: '2026-12-25',
    doi: '10.5281/zenodo.25619588',
    doiUrl: 'https://doi.org/10.5281/zenodo.25619588',
    zenodoUrl: 'https://zenodo.org/records/25619588',
    pdfUrl: 'https://zenodo.org/records/25619588/files/Transformer_Input_Geometry.pdf/content',
    keywords: [
      'Transformers',
      'Causal Self-Attention',
      'Information Propagation',
      'Token Order Sensitivity',
      'Autoregressive Generation',
    ],
    tldr:
      'Decomposes how token order propagates layer by layer via an antisymmetric bilinear write–response map Ω, and proves sharp two-sided total variation bounds linking prefix memory geometry to free-running autoregressive answer distributions.',
    abstract:
      'A prompt can change both a Transformer’s next-token predictions and how the tokens it generates influence later predictions. We study causal Transformers of fixed depth and width with bounded attention scores and smooth positionwise operations. A write at one position can alter what a later position writes to higher layers. An antisymmetric bilinear map measures how this effect changes when we reverse the order of the two writes. We use this map to decompose the memory difference between any two equal-length prompts layer by layer. We compare the prompts using a common sequence of reference token distributions, accumulating differences in predictions and in their responses to changes in the generated history. For answers no longer than a fixed multiple of the prompt length, we prove that the total variation distance between the two answer distributions tends to zero if and only if both accumulated differences tend to zero. Over this range of lengths, the accumulated difference in history responses is uniformly bounded. Total variation tends to one if and only if the accumulated prediction difference tends to infinity.',
    highlights: [
      {
        label: 'EQ. 03 // ORDER SENSITIVITY',
        title: 'Antisymmetric Bilinear Map Ω',
        detail:
          'Captures the non-commutative effect of swapping two writes: Ω_m(a, b) = R_m(b)W_m(a) − R_m(a)W_m(b). Strictly block lower-triangular in layer order—vanishing in Layer 1 and propagating only upward into deeper layers.',
      },
      {
        label: 'THEOREM 1 // LAYERWISE DECOMPOSITION',
        title: 'Exact Prompt-Memory Evolution Across Depth',
        detail:
          'Decomposes ∂_λ S_k into marked-input count differences plus propagated antisymmetric interactions U(k, j+1) Ω_{m_j} with remainder O((1 + log n)^{L−1} / n), separating depth L from L + 1 without positional encoding.',
      },
      {
        label: 'THEOREM 2 // GENERATIVE DISTINGUISHABILITY',
        title: 'Two-Sided Total Variation Characterization',
        detail:
          'Bounds TV(Q_x, Q_{x′}) from both sides by d = (d_0² + d_1²)^{1/2} up to O(n^{−1/2}), proving TV → 0 iff both prediction (d_0) and history-response (d_1) differences vanish, while TV → 1 iff d_0 → ∞.',
      },
    ],
    bibtex: `@misc{zhang2026layerwise,
  author       = {Zhang, Enquan},
  title        = {Layerwise Evolution of Input Geometry and Generative Behavior in Transformers},
  year         = {2026},
  month        = dec,
  publisher    = {Zenodo},
  version      = {1.0},
  doi          = {10.5281/zenodo.25619588},
  url          = {https://doi.org/10.5281/zenodo.25619588}
}`,
    featured: true,
    draft: false,
  },
];

export const publicPapers = papers.filter((p) => !p.draft);
