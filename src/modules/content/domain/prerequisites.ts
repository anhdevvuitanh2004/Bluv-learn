export type BookPrerequisites = { id: string; prerequisites: string[] };

export function validatePrerequisites(books: BookPrerequisites[]): string[] {
  const errors: string[] = [];
  const ids = new Set(books.map((book) => book.id));
  const graph = new Map(books.map((book) => [book.id, book.prerequisites]));

  for (const book of books) {
    for (const prerequisite of book.prerequisites) {
      if (!ids.has(prerequisite)) errors.push(`Book ${book.id} references missing prerequisite ${prerequisite}.`);
    }
  }

  const visited = new Set<string>();
  const active = new Set<string>();
  const visit = (id: string, path: string[]): void => {
    if (active.has(id)) {
      errors.push(`Prerequisite cycle includes ${[...path, id].join(' -> ')}.`);
      return;
    }
    if (visited.has(id)) return;
    active.add(id);
    for (const dependency of graph.get(id) ?? []) if (ids.has(dependency)) visit(dependency, [...path, id]);
    active.delete(id);
    visited.add(id);
  };

  for (const id of ids) visit(id, []);
  return errors;
}
