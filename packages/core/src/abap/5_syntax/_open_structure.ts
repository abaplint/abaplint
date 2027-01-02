import * as Expressions from "../2_statements/expressions";
import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {INode} from "../nodes/_inode";
import {IStructureComponent, ObjectReferenceType, StructureType, UnknownType, VoidType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {TypedIdentifier} from "../types/_typed_identifier";
import {CurrentScope} from "./_current_scope";
import {ChainStart, chainNames, findChainStart, hasComponents} from "./_dashed_variable";
import {ScopeType} from "./_scope_type";
import {removeEscape} from "../4_file_information/_identifier";

/** A structure between its BEGIN OF and END OF, a component can refer to the components above it */
export type OpenStructure = {
  readonly kind: "data" | "type",
  readonly name: AbstractToken,
  readonly filename: string,
  /** the components declared so far, without a nested structure that is not finished */
  readonly components: IStructureComponent[],
  /** the type of an INCLUDE that is not known, any component can come from it */
  unknownInclude?: VoidType | UnknownType,
};

/** The outermost structure being declared, if its name is "name" and "path" leads to a component above the
 * current one. The structure itself, and a nested structure that is not finished, cannot be used */
export function findOpenStructure(scope: CurrentScope, kind: OpenStructure["kind"], name: string,
                                  path: readonly string[]): TypedIdentifier | undefined {
  const open = scope.getOpenStructures();
  const outermost = open[0];
  if (outermost === undefined
      || outermost.kind !== kind
      || removeEscape(outermost.name.getStr()).toUpperCase() !== name.toUpperCase()) {
    return undefined;
  }

  const type = openType(open, path);
  return type ? new TypedIdentifier(outermost.name, outermost.filename, type) : undefined;
}

/** the type of the first structure in "open", as far as it is declared, undefined if it does not have the path */
function openType(open: readonly OpenStructure[], path: readonly string[]): AbstractType | undefined {
  if (path.length === 0) {
    return undefined;
  }

  const [current, nested] = open;
  const nestedName = nested && removeEscape(nested.name.getStr());
  const nestedNames = nestedName?.toUpperCase().split("-");
  if (nestedName && nestedNames && path.slice(0, nestedNames.length).join("-").toUpperCase() === nestedNames.join("-")) {
    const type = openType(open.slice(1), path.slice(nestedNames.length));
    return type ? new StructureType([{name: nestedName, type}]) : undefined;
  }

  if (current.components.length > 0) {
    const type = new StructureType(current.components);
    if (hasComponents(type, path)) {
      return type;
    }
  }
  return current.unknownInclude;
}

/** Like findChainStart, for the names in a declaration, eg. the operand of LIKE and INCLUDE STRUCTURE. These can
 * also start with an instance attribute in a static method, as only its type is used, or with the structure
 * being declared. In a definition of a class or interface a variable of the program that has the components
 * comes first, everywhere else the structure being declared */
export function findLikeStart(children: readonly INode[], scope: CurrentScope): ChainStart {
  const outer = findInstanceAttribute(children, scope) ?? findChainStart(children, scope);
  if (scope.getOpenStructures().length === 0) {
    return outer;
  }

  const names = chainNames(children);
  if (isDefinition(scope)
      && outer.variable !== undefined
      && hasComponents(outer.variable.getType(), names.slice((outer.next + 1) / 2))) {
    return outer;
  }

  for (let count = names.length - 1; count > 0; count--) {
    const variable = findOpenStructure(scope, "data", names.slice(0, count).join("-"), names.slice(count));
    if (variable) {
      return {variable, next: count * 2 - 1, notInScope: true};
    }
  }
  return outer;
}

/** The instance attribute a chain in a static method starts with. It hides a variable of the program with the
 * same name, unless only that one has the components */
function findInstanceAttribute(children: readonly INode[], scope: CurrentScope): ChainStart | undefined {
  const [name, ...path] = chainNames(children);
  const variable = scope.findExtraLikeType(name);
  if (variable === undefined
      || hasComponents(variable.getType(), path) === false && scope.findVariable(name) !== undefined) {
    return undefined;
  }
  return {variable, next: 1, notInScope: true};
}

/** "lcl=>struc-f" and "ref->struc-f" inside the declaration of the attribute "struc" of lcl, children[index] is "struc" */
export function findOpenAttribute(context: AbstractType | undefined, children: readonly INode[], index: number,
                                  scope: CurrentScope): TypedIdentifier | undefined {
  if (scope.getOpenStructures().length === 0
      || !(children[index].get() instanceof Expressions.AttributeName)
      || !(context instanceof ObjectReferenceType)
      || isDefinitionOf(scope, context.getIdentifierName()) === false) {
    return undefined;
  }
  const [name, ...path] = chainNames(children.slice(index));
  return findOpenStructure(scope, "data", name, path);
}

/** true inside the definition of the class or interface "name" */
export function isDefinitionOf(scope: CurrentScope, name: string): boolean {
  return isDefinition(scope) && scope.getName().toUpperCase() === name.toUpperCase();
}

function isDefinition(scope: CurrentScope): boolean {
  return scope.getType() === ScopeType.ClassDefinition || scope.getType() === ScopeType.Interface;
}
