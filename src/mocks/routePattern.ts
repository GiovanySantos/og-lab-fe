/** A route's pattern for MSW, from its path builder, which escapes the `:` of `:id`. */
export function routePattern(path: (id: string) => string): string {
  return path(':id').replaceAll('%3A', ':');
}
