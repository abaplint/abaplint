import * as Expressions from "../2_statements/expressions";
import {ExpressionNode} from "../nodes";
import {AbstractType} from "../types/basic/_abstract_type";
import {AnyType, CGenericType, CharacterType, CLikeType, CSequenceType, DataType, DateType, DecFloat16Type, DecFloat34Type,
  DecFloatType, FloatType, FloatingPointType, HexType, Integer8Type, IntegerType, NGenericType, NumericGenericType, NumericType,
  PackedType, PGenericType, SimpleType, StringType, TimeType, UnknownType, UTCLongType, VoidType, XGenericType, XSequenceType,
  XStringType} from "../types/basic";
import {calculationOf} from "./_bit_arithmetic";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {hasGenericLengthFieldSymbol} from "./_typing_check";
import {constantNumber} from "./_constant_operand";
import {FieldLength} from "./expressions/field_length";
import {Target} from "./expressions/target";

function isHex(type: AbstractType): boolean {
  return type instanceof HexType || type instanceof XStringType || type instanceof XGenericType || type instanceof XSequenceType;
}

function isNumber(type: AbstractType): boolean {
  return type instanceof IntegerType
    || type instanceof Integer8Type
    || type instanceof PackedType
    || type instanceof FloatType
    || type instanceof FloatingPointType
    || type instanceof DecFloatType
    || type instanceof DecFloat16Type
    || type instanceof DecFloat34Type
    || type instanceof PGenericType
    || type instanceof NumericGenericType;
}

/** the types utclong can be converted to and from losslessly, and the types that can stand for them */
function isUTCLongPartner(type: AbstractType): boolean {
  return type instanceof UTCLongType
    || type instanceof CharacterType
    || type instanceof StringType
    || type instanceof CGenericType
    || type instanceof CSequenceType
    || type instanceof CLikeType
    || type instanceof SimpleType
    || type instanceof DataType
    || type instanceof AnyType
    || type instanceof VoidType
    || type instanceof UnknownType;
}

function isFloat(type: AbstractType | undefined): boolean {
  return type instanceof FloatType || type instanceof FloatingPointType;
}

function isDateOrTime(type: AbstractType): boolean {
  return type instanceof DateType || type instanceof TimeType;
}

/** 8 for d, 6 for t */
function digits(type: DateType | TimeType): number {
  return type instanceof DateType ? 8 : 6;
}

/** a pair of types the lossless assignment never accepts, whatever the value, as described for "EXACT" in the ABAP
 * keyword documentation: conversions which are not allowed, and targets too short for any value of the source */
function forbidden(source: AbstractType, target: AbstractType): boolean {
  // x and xstring with n, d, t, utclong and the numeric types, in both directions
  const hexPartner = (t: AbstractType) => t instanceof NumericType || isDateOrTime(t) || t instanceof UTCLongType || isNumber(t);
  if ((isHex(source) && hexPartner(target)) || (isHex(target) && hexPartner(source))) {
    return true;
  }
  // utclong with every type but c and string
  if ((source instanceof UTCLongType && !isUTCLongPartner(target)) || (target instanceof UTCLongType && !isUTCLongPartner(source))) {
    return true;
  }
  // the length of a generic n is not known, the other generic types are not part of the pairs below
  if (source instanceof NGenericType || target instanceof NGenericType) {
    return false;
  }
  if (source instanceof UTCLongType && target instanceof CharacterType) {
    return target.getLength() < 27;
  }

  if (source instanceof DateType || source instanceof TimeType) {
    if ((source instanceof DateType && target instanceof TimeType) || (source instanceof TimeType && target instanceof DateType)) {
      return true;
    } else if (target instanceof IntegerType) {
      // b and s
      return target.getBytes() < 4;
    } else if (target instanceof CharacterType) {
      return target.getLength() < digits(source);
    } else if (target instanceof NumericType) {
      return target.getLength() !== digits(source);
    } else if (target instanceof PackedType) {
      // places in front of the decimal point
      return target.getLength() * 2 - 1 - target.getDecimals() < digits(source) - 1;
    }
    return false;
  }

  if (source instanceof CharacterType) {
    if (target instanceof DateType || target instanceof TimeType) {
      return source.getLength() < digits(target);
    } else if (target instanceof HexType) {
      return source.getLength() < target.getLength() * 2;
    }
  } else if (source instanceof HexType) {
    if (target instanceof HexType) {
      return source.getLength() !== target.getLength();
    } else if (target instanceof CharacterType) {
      return target.getLength() < source.getLength() * 2;
    }
  } else if (source instanceof NumericType) {
    if (target instanceof CharacterType) {
      return target.getLength() < source.getLength();
    } else if (target instanceof DateType || target instanceof TimeType) {
      return source.getLength() !== digits(target);
    }
  }

  return false;
}

/** the generic type of a type whose length is not known statically. A substring of d or t, "d(len)", has type n */
function genericOfLength(type: AbstractType): AbstractType {
  if (type instanceof CharacterType) {
    return CGenericType.get();
  } else if (type instanceof HexType) {
    return XGenericType.get();
  } else if (type instanceof PackedType) {
    return PGenericType.get();
  } else if (type instanceof NumericType || type instanceof DateType || type instanceof TimeType) {
    return NGenericType.get();
  }
  return type;
}

/** the chain an offset or length of the operand or target belongs to: the target itself, or a single field chain */
function substringChain(node: ExpressionNode): ExpressionNode | undefined {
  if (node.get() instanceof Expressions.Target) {
    return node;
  }
  const children = node.getChildren();
  const chain = children.length === 1 ? children[0] : undefined;
  return chain instanceof ExpressionNode && chain.get() instanceof Expressions.FieldChain ? chain : undefined;
}

/** "foo+off(len)" or "foo(len)" with a variable "len", or "foo+off" with a variable "off": the length of the substring
 * is only known at runtime. A constant counts as known, "foo+off(2)" has the length 2 */
function hasVariableLength(node: ExpressionNode, input: SyntaxInput): boolean {
  const chain = substringChain(node);
  const offset = chain?.findDirectExpression(Expressions.FieldOffset);
  const length = chain?.findDirectExpression(Expressions.FieldLength);
  const variable = (part: ExpressionNode | undefined) => {
    const field = part?.findDirectExpression(Expressions.SimpleFieldChain2);
    return field !== undefined && constantNumber(field, input) === undefined;
  };
  if (length !== undefined && FieldLength.isFull(length) === false) {
    return variable(length);
  }
  return variable(offset);
}

/** the generic type of an operand or target whose length is not known statically: a field symbol typed c, n, x or p,
 * a substring of variable length, "foo(len)", or a literal with a text symbol, "'text'(001)". Other operands keep
 * their type */
function genericIfLengthUnknown(type: AbstractType, operand: ExpressionNode, input: SyntaxInput): AbstractType {
  if (operand.findFirstExpression(Expressions.TextElementString) === undefined
      && hasVariableLength(operand, input) === false
      && hasGenericLengthFieldSymbol(operand, input) === false) {
    return type;
  }
  return genericOfLength(type);
}

/** the type the target gives "EXACT #( )", see setTargetOfExact */
const targetsOfExact = new WeakMap<ExpressionNode, AbstractType>();

/** "x4(2) = source." or "<c> = source.", the target passes the type of the whole field, or of the field symbol's
 * typing, to the source. "EXACT #( )" is checked against the substring, "x LENGTH 2", or against a generic type if the
 * length is not known statically. Call before the source is checked */
export function setTargetOfExact(source: ExpressionNode | undefined, target: ExpressionNode | undefined,
                                 targetType: AbstractType | undefined, input: SyntaxInput): void {
  if (source === undefined || target === undefined || targetType === undefined) {
    return;
  }
  const substring = Target.substringType(target);
  const type = genericIfLengthUnknown(substring ?? targetType, target, input);
  if (type !== targetType) {
    targetsOfExact.set(source, type);
  }
}

/** "EXACT type( operand )" is a lossless assignment, "EXACT type( calculation )" a lossless calculation. Reports what
 * is a syntax error whatever the value, returns true if reported */
export function checkExact(node: ExpressionNode, argument: ExpressionNode | undefined, argumentType: AbstractType | undefined,
                           targetType: AbstractType | undefined, input: SyntaxInput): boolean {
  if (argument === undefined) {
    return false;
  }

  const calculation = calculationOf(argument, input);
  if (calculation.arithmetic === true) {
    const operator = calculation.operators.find(o => o === "DIV" || o === "MOD" || o === "**");
    if (operator !== undefined) {
      const message = `EXACT, operator ${operator} cannot be used in a lossless calculation`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return true;
    }
    // the calculation type is f if an operand is f, unless a decimal floating point operand is involved
    if (isFloat(argumentType) || isFloat(targetType)) {
      const message = "EXACT, type f cannot be used in a lossless calculation, neither as operand nor as target";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return true;
    }
    return false;
  } else if (calculation.bit === true || argumentType === undefined || targetType === undefined) {
    return false;
  }

  const target = node.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() === "#"
    ? targetsOfExact.get(node) ?? targetType : targetType;
  if (forbidden(genericIfLengthUnknown(argumentType, argument, input), target)) {
    const message = `EXACT, ${describe(argumentType)} cannot be converted losslessly to ${describe(target)}`;
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return true;
  }
  return false;
}

function describe(type: AbstractType): string {
  return type.toText(0).replace(/```/g, "");
}
