import {CurrentScope} from "./_current_scope";
import {superClassChain} from "./_super_classes";

/** Exception classes listed in order, in the CATCH statements of a TRY or in a RAISING clause, must
 * list a subclass before its super classes. Returns the super class of className that is already in listed,
 * only found when the lineage of className is known up to that class, void classes are skipped */
export function findListedSuperclass(className: string, listed: ReadonlySet<string>, scope: CurrentScope): string | undefined {
  if (listed.size === 0) {
    return undefined;
  }
  const cls = scope.findClassDefinition(className);
  if (cls === undefined) {
    return undefined;
  }
  return superClassChain(cls, scope).supers.find(s => listed.has(s.name))?.name;
}
