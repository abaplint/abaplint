import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {InstanceArrow} from "../1_lexer/tokens";
import {CharacterType, Integer8Type, IntegerType, NumericType, PackedType, StringType, StructureType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {ClassAttribute} from "../types/class_attribute";
import {IdentifierMeta, TypedIdentifier} from "../types/_typed_identifier";
import {ObjectOriented} from "./_object_oriented";
import {SyntaxInput} from "./_syntax_input";

/** A constant, CONSTANTS, not a READ-ONLY attribute. With builtIn also a built-in constant that has a value, "space",
 * the built-in system fields, "sy-index", have none */
export function isConstant(identifier: TypedIdentifier, options?: {builtIn: boolean}): boolean {
  if (identifier instanceof ClassAttribute) {
    return false;
  }
  const meta = identifier.getMeta();
  if (meta.includes(IdentifierMeta.ReadOnly) === false) {
    return false;
  } else if (meta.includes(IdentifierMeta.Static)) {
    return true;
  }
  return options?.builtIn === true && meta.includes(IdentifierMeta.BuiltIn) && identifier.getValue() !== undefined;
}

/** The constant a "SimpleFieldChain2" starts with, undefined for a variable.
 * An attribute behind "->" is not resolved here */
export function findConstant(field: ExpressionNode, input: SyntaxInput): TypedIdentifier | undefined {
  const children = field.getChildren();
  if (children.some(c => c.get() instanceof InstanceArrow)) {
    return undefined;
  }

  if (children[0].get() instanceof Expressions.ClassName) {
    const def = input.scope.findObjectDefinition(children[0].concatTokens());
    return new ObjectOriented(input.scope).searchConstantName(def, children[2]?.concatTokens());
  }

  const found = input.scope.findVariable(children[0].concatTokens());
  return found !== undefined && isConstant(found) ? found : undefined;
}

/** The number a constant, or a component of a structured one, stands for. Undefined for a variable,
 * and if the value is not known or not a whole number without sign */
export function constantNumber(field: ExpressionNode, input: SyntaxInput): number | undefined {
  const constant = findConstant(field, input);
  if (constant === undefined) {
    return undefined;
  }

  let type: AbstractType | undefined = constant.getType();
  let value = constant.getValue();
  const children = field.getChildren();
  // a class name is followed by "=>" and the attribute name
  const first = children[0].get() instanceof Expressions.ClassName ? 3 : 1;
  for (const child of children.slice(first)) {
    if (child.get() instanceof Expressions.ComponentName) {
      const name = child.concatTokens().toUpperCase();
      if (!(type instanceof StructureType) || typeof value !== "object") {
        return undefined;
      }
      type = type.getComponentByName(name);
      value = Object.entries(value).find(([key]) => key.toUpperCase() === name)?.[1];
    }
  }

  if (typeof value !== "string") {
    return undefined;
  }
  const digits = value.match(/^(['`]?)(\d+)\1$/)?.[2];
  if (digits === undefined) {
    return undefined;
  } else if (type instanceof CharacterType || type instanceof NumericType) {
    // a longer value does not fit the constant
    return digits.length <= type.getLength() ? Number(digits) : undefined;
  } else if (type instanceof IntegerType || type instanceof Integer8Type || type instanceof StringType
      || (type instanceof PackedType && type.getDecimals() === 0)) {
    return Number(digits);
  }
  // eg. the digits of a byte-like constant are hexadecimal
  return undefined;
}
