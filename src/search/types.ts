export type Block = [anchor: string, text: string, kind?: number | 'Code' | 'Equation' | 'Figure'];

export interface SearchNote {
  url: string;
  title: string;
  series: string;
  part?: number;
  lang: string;
  description: string;
  tags: string[];
  blocks: Block[];
}

// Passage numbers stay in reading order. -1 is the summary, -2 a note-level match.
export interface Match {
  doc: number;
  hits: number[];
  best: number;
}

export interface Answer {
  matches: Match[];
  suggestion?: string;
}

export interface Request {
  id: number;
  query: string;
  language: string;
}

export interface Reply extends Answer {
  id: number;
}
