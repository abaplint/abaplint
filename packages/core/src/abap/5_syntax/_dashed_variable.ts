import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {Identifier} from "../1_lexer/tokens/identifier";
import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {INode} from "../nodes/_inode";
import {StructureType, TableType, UnknownType, VoidType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {TypedIdentifier} from "../types/_typed_identifier";
import {CurrentScope} from "./_current_scope";
import {ComponentName} from "./expressions/component_name";
import {removeEscape} from "../4_file_information/_identifier";

export type ChainStart = {
  variable: TypedIdentifier | undefined,
  /** index of the first child behind the name of the variable */
  next: number,
  /** findVariable does not find the variable: a structure that is being declared, or an instance attribute in a
   * static method */
  notInScope?: boolean,
};

/**
 * The variable a chain of names starts with. Outside of classes the name of a variable can contain dashes, so
 * "a-b-c" is the component "c" of a variable "a-b", or the component "b-c" or "c" of "b" of a variable "a".
 * The longest name is used, but a variable "a" that has the components hides a dashed name of an outer scope
 */
export function findChainStart(children: readonly INode[], scope: CurrentScope): ChainStart {
  const first = children[0].getFirstToken().getStr();
  const simple: ChainStart = {variable: scope.findVariable(first), next: 1};
  const names = chainNames(children);

  for (let count = names.length; count > 1; count--) {
    const dashed = names.slice(0, count).join("-");
    const variable = scope.findVariable(dashed);
    if (variable === undefined) {
      continue;
    } else if (simple.variable !== undefined
        && scope.isInnerVariable(first, dashed)
        && hasComponents(simple.variable.getType(), names.slice(1))) {
      return simple;
    }
    return {variable, next: count * 2 - 1};
  }

  return simple;
}

/** the names separated by dashes at the start of the chain */
export function chainNames(children: readonly INode[]): string[] {
  const names: string[] = [removeEscape(children[0].getFirstToken().getStr())];
  for (let i = 1; i + 1 < children.length && children[i].getFirstToken().getStr() === "-"; i += 2) {
    const name = children[i + 1];
    if (name instanceof ExpressionNode && !(name.get() instanceof Expressions.ComponentName)
        || /^[\w/%$*~]+$/.test(name.getFirstToken().getStr()) === false) {
      break;
    }
    names.push(name.getFirstToken().getStr());
  }
  return names;
}

export function hasComponents(type: AbstractType | undefined, names: readonly string[]): boolean {
  if (type instanceof TableType && type.isWithHeader()) {
    type = type.getRowType();
  }
  if (names.length === 0 || type instanceof VoidType || type instanceof UnknownType) {
    return true;
  } else if (!(type instanceof StructureType)) {
    return false;
  }
  for (let count = names.length; count > 0; count--) {
    const component = type.getComponentByName(names.slice(0, count).join("-"));
    if (component !== undefined && hasComponents(component, names.slice(count))) {
      return true;
    }
  }
  return false;
}

/** The name of a definition as one token, the lexer splits a name with dashes */
export function definitionToken(name: ExpressionNode): AbstractToken {
  const first = name.getFirstToken();
  return name.countTokens() > 1 ? new Identifier(first.getStart(), name.concatTokens()) : first;
}

/** The type and the value of the component of a constant that the names from children[next] on stand for */
export function constantComponent(constant: TypedIdentifier, children: readonly INode[], next: number) {
  let type: AbstractType | undefined = constant.getType();
  let value: string | {[index: string]: string} | undefined = constant.getValue();
  for (let i = next; i < children.length; i++) {
    if (!(children[i].get() instanceof Expressions.ComponentName)) {
      continue;
    }
    const last: number = ComponentName.findDashed(type, children, i)?.last ?? i;
    const name: string = children.slice(i, last + 1).map(c => c.getFirstToken().getStr()).join("").toUpperCase();
    type = type instanceof StructureType ? type.getComponentByName(name) : undefined;
    value = typeof value === "object"
      ? Object.entries(value).find(([key]) => key.toUpperCase() === name)?.[1]
      : undefined;
    i = last;
  }
  return {type, value};
}
