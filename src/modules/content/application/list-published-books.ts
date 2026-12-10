import type { ContentReader } from './content-reader';

export function listPublishedBooks(reader: ContentReader, locale: 'en' | 'vi') {
  return reader.listPublished(locale);
}
