export function countByPrefix(items) {
  const counts = {};
  for ( const item of items ?? [] ) {
    const identifier = item.identifier ?? "";
    const end = identifier.indexOf("-");
    if ( end < 1 ) continue;
    const prefix = identifier.slice(0, end);
    counts[prefix] = (counts[prefix] ?? 0) + 1;
  }
  return counts;
}
