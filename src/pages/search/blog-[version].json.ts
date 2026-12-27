import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { catalog } from '../../search/catalog';

export async function getStaticPaths() {
  const { body, version } = await catalog(await getCollection('blog'));
  return [{ params: { version }, props: { body } }];
}

export const GET: APIRoute = ({ props }) =>
  new Response(props.body, { headers: { 'Content-Type': 'application/json' } });
