export interface ResearchFocus {
  index: string;
  title: string;
  summary: string;
  tags: string[];
}

export interface Profile {
  name: string;
  handle: string;
  role: string;
  university: string;
  location: string;
  status: string;
  email: string;
  github: string;
  orcid: string;
  googleScholar: string | null;
  openreview: string | null;
  x: string | null;
  avatar: string | null;
  cv: string | null;
  tagline: string;
  bio: string;
}

export const profile: Profile = {
  name: 'Enquan Zhang',
  handle: 'von-Neumann101',
  role: 'Undergraduate in Digital Media Technology',
  university: 'Beijing University of Posts and Telecommunications',
  location: 'Beijing, CN',
  status: 'Mechanistic Interpretability',
  email: 'zhenqu101.ai@gmail.com',
  github: 'https://github.com/von-Neumann101',
  orcid: 'https://orcid.org/0009-0003-6331-2378',
  googleScholar: null,
  openreview: null,
  x: null,
  avatar: null,
  cv: null,
  tagline: 'Mechanistic Interpretability.',
  bio: 'Enquan Zhang · Beijing University of Posts and Telecommunications.',
};

export const researchFocus: ResearchFocus[] = [
  {
    index: '01',
    title: 'Mechanistic Interpretability',
    summary:
      'Understanding how neural networks represent features, compose internal computations, and organize information across layers.',
    tags: ['Mechanistic Interpretability'],
  },
];
