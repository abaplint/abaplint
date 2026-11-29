/** the source or association a name refers to: one with an alias is named by its alias only, others by their name,
 * for an association the name of its target */
export function findNamed<T extends {name: string, as: string | undefined}>(list: readonly T[], name: string): T | undefined {
  const upper = name.toUpperCase();
  return list.find(s => (s.as ?? s.name).toUpperCase() === upper);
}
