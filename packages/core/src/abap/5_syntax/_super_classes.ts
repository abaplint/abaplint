import {IClassDefinition} from "../types/_class_definition";
import {CurrentScope} from "./_current_scope";

export interface ISuperClass {
  /** upper case */
  name: string;
  /** undefined for a void or unknown class, which ends the chain */
  definition: IClassDefinition | undefined;
}

export interface ISuperClassChain {
  /** the super classes, the nearest first */
  supers: ISuperClass[];
  /** the chain ends with a known class without super class, not with a void or unknown class or a cycle */
  complete: boolean;
}

/** The super classes of a class, followed as long as they are known and do not repeat */
export function superClassChain(cls: IClassDefinition, scope: CurrentScope): ISuperClassChain {
  const supers: ISuperClass[] = [];
  const visited = new Set<string>([cls.getName().toUpperCase()]);
  let name = cls.getSuperClass()?.toUpperCase();
  while (name !== undefined) {
    if (visited.has(name)) {
      return {supers, complete: false};
    }
    visited.add(name);
    const definition = scope.findClassDefinition(name);
    supers.push({name, definition});
    if (definition === undefined) {
      return {supers, complete: false};
    }
    name = definition.getSuperClass()?.toUpperCase();
  }
  return {supers, complete: true};
}
