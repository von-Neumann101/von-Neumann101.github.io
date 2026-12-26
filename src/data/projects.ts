export interface Project {
  slug: string;
  index: string;
  title: string;
  category: 'Research Project' | 'Engineering Exploration';
  year: string;
  tags: string[];
  summary: string;
  question: string;
  example: { caption: string; columns: string[]; rows: string[][] };
  sections: { title: string; paragraphs: string[] }[];
}

export const projects: Project[] = [];
