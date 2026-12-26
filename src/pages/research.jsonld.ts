import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { publicPapers } from '../data/papers';
import { profile } from '../data/profile';
import { projects } from '../data/projects';

// A static, machine-readable description of the same public content as
// the site. Cross-document references use stable canonical URLs.
export const GET: APIRoute = async ({ site }) => {
  const url = (path: string) => new URL(path, site).href;
  const person = { '@id': url('/#person') };
  const website = { '@id': url('/#website') };
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  const papers = publicPapers.map(paper => ({
    '@type': 'ScholarlyArticle',
    '@id': url(`/papers/${paper.slug}/`),
    name: paper.title,
    author: paper.authors.map(author => author.self
      ? person
      : { '@type': 'Person', name: author.name, url: author.url }),
    datePublished: paper.date,
    identifier: paper.doi,
    sameAs: paper.doiUrl,
    keywords: paper.keywords,
  }));
  const notes = posts.map(({ id, data }) => {
    const paper = publicPapers.find(p => p.slug === data.paperSlug);
    return {
      '@type': 'BlogPosting',
      '@id': url(`/blog/${id}/`),
      name: data.title,
      author: person,
      isPartOf: website,
      inLanguage: data.lang,
      datePublished: data.pubDate.toISOString(),
      dateModified: data.updatedDate?.toISOString(),
      keywords: data.tags,
      about: paper ? { '@id': url(`/papers/${paper.slug}/`) } : undefined,
    };
  });
  const work = projects.map(project => ({
    '@type': 'CreativeWork',
    '@id': url(`/projects/${project.slug}/`),
    name: project.title,
    keywords: project.tags,
    isPartOf: website,
  }));
  const graph = [
    { ...website, '@type': 'WebSite', url: url('/'), name: profile.name, publisher: person },
    {
      ...person, '@type': 'Person', name: profile.name, url: url('/'),
      sameAs: [profile.orcid, profile.github],
      affiliation: { '@type': 'Organization', name: profile.university },
    },
    ...papers, ...notes, ...work,
  ];
  return Response.json({ '@context': 'https://schema.org', '@graph': graph }, {
    headers: { 'Content-Type': 'application/ld+json' },
  });
};
