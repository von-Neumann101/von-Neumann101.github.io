import { createSearch } from './engine';
import type { Request, SearchNote } from './types';

let search: ReturnType<typeof createSearch>;

self.onmessage = ({ data }: MessageEvent<SearchNote[] | Request>) => {
  if (Array.isArray(data)) {
    search = createSearch(data);
    return;
  }
  self.postMessage({ id: data.id, ...search(data.query, data.language) });
};
