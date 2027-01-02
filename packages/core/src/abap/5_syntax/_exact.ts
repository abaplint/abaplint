import * as Expressions from "../2_statements/expressions";
import * as Statements from "../2_statements/statements";
import {ExpressionNode, StatementNode, TokenNode} from "../nodes";
import {AbstractType} from "../types/basic/_abstract_type";
import {AnyType, CGenericType, CharacterType, CLikeType, CSequenceType, DataReference, DataType, DateType, DecFloat16Type,
  DecFloat34Type, DecFloatType, FloatType, FloatingPointType, HexType, Integer8Type, IntegerType, NGenericType,
  NumericGenericType, NumericType, PackedType, PGenericType, SimpleType, StringType, StructureType, TableType, TimeType,
  UnknownType, UTCLongType, VoidType, XGenericType, XSequenceType, XStringType} from "../types/basic";
import {calculationOf} from "./_bit_arithmetic";
import {BuiltInCall} from "./_builtin_call";
import {constructors} from "./_parenthesized_operand";
import {Source} from "./expressions/source";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";
import {hasGenericLengthFieldSymbol} from "./_typing_check";
import {constantNumber} from "./_constant_operand";
import {FieldLength} from "./expressions/field_length";
import {FieldOffset} from "./expressions/field_offset";
import {Target} from "./expressions/target";
import {characterLikeLength, columns} from "./_character_start";
import {TypeUtils} from "./_type_utils";

function isHex(type: AbstractType): boolean {
  return isFixedHex(type) || type instanceof XStringType;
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

/** x and the generic byte-like types. The documentation excludes xstring too, but it is expected to be accepted */
function isFixedHex(type: AbstractType | undefined): boolean {
  return type instanceof HexType || type instanceof XGenericType || type instanceof XSequenceType;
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

/** the types of two components or rows are the same: structures with the same component types in the same nesting, the
 * names of the components do not matter, tables with the same row type, whatever their kind and key. True also if this
 * cannot be decided, eg. for void types, or for two references of the same kind */
function sameType(source: AbstractType, target: AbstractType, utils: TypeUtils): boolean {
  const undecided = (t: AbstractType) => t instanceof VoidType || t instanceof UnknownType || t instanceof AnyType || t instanceof DataType;
  const constructed = (t: AbstractType) => t instanceof StructureType || t instanceof TableType || TypeUtils.isReference(t);
  if (undecided(source) || undecided(target)) {
    return true;
  } else if (source instanceof StructureType && target instanceof StructureType) {
    const sourceColumns = columns(source);
    const targetColumns = columns(target);
    return sourceColumns.length === targetColumns.length
      && sourceColumns.every((column, i) => sameType(column.type, targetColumns[i].type, utils));
  } else if (source instanceof TableType && target instanceof TableType) {
    return sameType(source.getRowType(), target.getRowType(), utils);
  } else if (TypeUtils.isReference(source) && TypeUtils.isReference(target)) {
    return (source instanceof DataReference) === (target instanceof DataReference);
  } else if (constructed(source) || constructed(target)) {
    return false;
  }
  return utils.isFieldSymbolCompatible(source, target);
}

/** a structure is only assigned losslessly to a structure with the same component types. There is no conversion to or
 * from any other type, also not for a character-like structure. Of the generic types, any and data can stand for every
 * structure, simple and clike for a flat one */
function forbiddenStructure(sourceType: AbstractType, targetType: AbstractType, utils: TypeUtils): boolean {
  const source = TypeUtils.withoutHeader(sourceType);
  const target = TypeUtils.withoutHeader(targetType);
  if (source instanceof StructureType && target instanceof StructureType) {
    return sameType(source, target, utils) === false;
  }
  const structure = source instanceof StructureType ? source : target;
  const other = source instanceof StructureType ? target : source;
  if (!(structure instanceof StructureType)
      || other === undefined
      || other instanceof AnyType
      || other instanceof DataType
      || other instanceof VoidType
      || other instanceof UnknownType) {
    return false;
  } else if (other instanceof SimpleType || other instanceof CLikeType) {
    return TypeUtils.isDeep(structure);
  }
  return true;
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

/** the operand or target is a substring whose length is only known at runtime, it possibly fits a structure. A substring
 * of a string is a string */
function isVariableSubstring(node: ExpressionNode | undefined, type: AbstractType, input: SyntaxInput): boolean {
  return node !== undefined
    && !(type instanceof StringType)
    && !(type instanceof XStringType)
    && hasVariableLength(node, input);
}

/** a substring of a character-like structure has the type of the structure, here it is c of the length of the substring.
 * If it covers the whole structure, "struct(5)" or "struct+0(*)", it stands for the structure itself. Other operands and
 * targets keep their type */
function typeOfStructureSubstring(node: ExpressionNode, type: AbstractType, input: SyntaxInput): AbstractType {
  const structure = TypeUtils.withoutHeader(type);
  const chain = substringChain(node);
  const offsetNode = chain?.findDirectExpression(Expressions.FieldOffset);
  const lengthNode = chain?.findDirectExpression(Expressions.FieldLength);
  if (!(structure instanceof StructureType)
      || (offsetNode === undefined && lengthNode === undefined)
      || hasVariableLength(node, input)) {
    return type;
  }
  const total = characterLikeLength(structure);
  const offset = offsetNode ? FieldOffset.value(offsetNode, input) : 0;
  const length = lengthNode && FieldLength.isFull(lengthNode) === false ? FieldLength.value(lengthNode, input)
    : total !== undefined && offset !== undefined ? total - offset : undefined;
  if (length === undefined || length <= 0) {
    return AnyType.get();
  }
  return length === total ? type : new CharacterType(length);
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

/** the type of an operand as far as it is known statically: c for a substring of a structure, a generic type if the length
 * is only known at runtime */
export function staticTypeOfOperand(operand: ExpressionNode, type: AbstractType, input: SyntaxInput): AbstractType {
  return genericIfLengthUnknown(typeOfStructureSubstring(operand, type, input), operand, input);
}

/** the type of the part of the target that is written: the substring, or a generic type if its length is not known statically */
function typeOfTarget(target: ExpressionNode, targetType: AbstractType, input: SyntaxInput): AbstractType {
  const type = typeOfStructureSubstring(target, Target.substringType(target) ?? targetType, input);
  return genericIfLengthUnknown(type, target, input);
}

/** the target of "EXACT #( )" and the type it gives, see setTargetOfExact */
const targetsOfExact = new WeakMap<ExpressionNode | StatementNode, {node: ExpressionNode, type: AbstractType}>();

/** "x4(2) = source." or "<c> = source.", the target passes the type of the whole field, or of the field symbol's
 * typing, to the source. "EXACT #( )" is checked against the substring, "x LENGTH 2", or against a generic type if the
 * length is not known statically. Call before the source is checked */
export function setTargetOfExact(source: ExpressionNode | undefined, target: ExpressionNode | undefined,
                                 targetType: AbstractType | undefined, input: SyntaxInput): void {
  if (source === undefined || target === undefined || targetType === undefined) {
    return;
  }
  targetsOfExact.set(source, {node: target, type: typeOfTarget(target, targetType, input)});
}

/** the numeric functions a lossless calculation can use. The documentation leaves out nmax and nmin, they are expected to
 * be possible too */
const losslessFunctions = new Set(["ABS", "SIGN", "CEIL", "FLOOR", "TRUNC", "FRAC", "ROUND", "RESCALE", "NMAX", "NMIN"]);

/** parameters of the functions above that control the function, their type is not part of the calculation */
const controlParameters = new Set(["DEC", "PREC", "MODE"]);

/** built-in functions that are parsed as part of a source, "bit-set" starts with the token "BIT" */
const sourceFunctions = new Map([["BIT", "bit-set"], ["BOOLX", "boolx"], ["BOOLC", "boolc"], ["XSDBOOL", "xsdbool"]]);

/** the types of the operands of lossless calculations, only filled for the sources registered by prepareExact */
const operandTypes = new WeakMap<ExpressionNode, AbstractType | undefined>();

/** called by Source with the type of the first operand of the source, before anything is calculated with it */
export function recordOperandType(source: ExpressionNode, type: AbstractType | undefined): void {
  if (operandTypes.has(source)) {
    operandTypes.set(source, type);
  }
}

type LosslessCalculation = {
  /** the sources whose operands determine the type of the calculation */
  sources: ExpressionNode[],
  /** the first operator or operand the calculation does not allow */
  notAllowed: string | undefined,
};

/** collects the operands of a lossless calculation, including the arguments of its functions */
function collect(source: ExpressionNode, typed: boolean, input: SyntaxInput, result: LosslessCalculation): void {
  if (typed === true) {
    result.sources.push(source);
  }

  const children = source.getChildren();
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child instanceof TokenNode) {
      const text = child.getFirstToken().getStr().toUpperCase();
      if (constructors.has(text)) {
        result.notAllowed ??= `constructor expression ${text}`;
      } else if (sourceFunctions.has(text) && children[i + 2]?.concatTokens().toUpperCase() !== "NOT") {
        result.notAllowed ??= `function ${sourceFunctions.get(text)}( )`;
      } else {
        if (text === "BIT") {
          result.notAllowed ??= "operator BIT-NOT";
        } else if (text === "&&") {
          result.notAllowed ??= "operator &&";
        }
        continue;
      }
      // the arguments are calculations of their own
      while (i < children.length - 1 && children[i].concatTokens() !== ")") {
        i++;
      }
      continue;
    }

    const get = child.get();
    if (get instanceof Expressions.ArithOperator) {
      const operator = child.concatTokens().toUpperCase();
      if (operator === "DIV" || operator === "MOD" || operator === "**" || operator.startsWith("BIT-")) {
        result.notAllowed ??= `operator ${operator}`;
      }
    } else if (get instanceof Expressions.Source) {
      collect(child, typed, input, result);
    } else if (get instanceof Expressions.MethodCallChain) {
      const call = BuiltInCall.fromChain(child, input);
      const name = call === undefined ? undefined : BuiltInCall.callName(call);
      if (call === undefined || name === undefined) {
        result.notAllowed ??= `method call ${child.concatTokens()}`;
      } else if (losslessFunctions.has(name.toUpperCase()) === false) {
        result.notAllowed ??= `function ${name.toLowerCase()}( )`;
      } else {
        for (const argument of BuiltInCall.callArguments(call)) {
          const control = argument.name !== undefined && controlParameters.has(argument.name.toUpperCase());
          collect(argument.source, typed && control === false, input, result);
        }
      }
    } else if (get instanceof Expressions.StringTemplate) {
      result.notAllowed ??= "string template";
    } else if (get instanceof Expressions.Cast) {
      result.notAllowed ??= "constructor expression CAST";
    } else if (get instanceof Expressions.FieldChain && child.findFirstExpression(Expressions.TableExpression) !== undefined) {
      result.notAllowed ??= `table expression ${child.concatTokens()}`;
    }
  }
}

/** the argument of EXACT is a calculation: it has an arithmetic operator or a sign, or it is a numeric function.
 * Undefined if it is a single operand or a bit expression */
function losslessCalculation(argument: ExpressionNode, input: SyntaxInput): LosslessCalculation | undefined {
  const calculation = calculationOf(argument, input);
  const call = BuiltInCall.fromSource(argument, input);
  if (calculation.arithmetic === false && (call === undefined || BuiltInCall.isNumeric(call) === false)) {
    return undefined;
  }
  return collectCalculation(argument, input);
}

function collectCalculation(source: ExpressionNode, input: SyntaxInput): LosslessCalculation {
  const result: LosslessCalculation = {sources: [], notAllowed: undefined};
  collect(source, true, input, result);
  return result;
}

/** returns true if something is reported */
type ExactCheck = (argumentType: AbstractType | undefined, targetType: AbstractType | undefined) => boolean;

/** to be called before the syntax of the argument is checked, returns the check to be called after it */
export function prepareExact(node: ExpressionNode, argument: ExpressionNode | undefined, input: SyntaxInput): ExactCheck {

  const calculation = argument === undefined ? undefined : losslessCalculation(argument, input);
  return prepare(node, argument, calculation, input);
}

/** "COMPUTE EXACT target = source." is always a lossless calculation, also with a single operand. "MOVE EXACT source TO
 * target." is a lossless assignment of a data object. To be called before the syntax of the source is checked, returns
 * the check to be called after it, undefined for a statement without EXACT */
export function prepareExactStatement(node: StatementNode, input: SyntaxInput): ExactCheck | undefined {
  const source = node.findDirectExpression(Expressions.Source);
  if (source === undefined || node.findDirectTokenByText("EXACT") === undefined) {
    return undefined;
  }

  const target = node.findDirectExpression(Expressions.Target);
  if (node.get() instanceof Statements.Compute) {
    const check = prepare(node, source, collectCalculation(source, input), input);
    return (sourceType, targetType) => check(sourceType, targetType)
      || Source.reportNonNumericOperand(sourceType, source, input)
      || (target !== undefined && Source.reportNonNumericOperand(targetType, target, input));
  }

  const before = input.issues.length;
  const check = prepare(node, source, undefined, input);
  return (sourceType, targetType) => {
    if (input.issues.length === before && BuiltInCall.isDataObject(source) === false) {
      const message = `MOVE EXACT, the source must be a data object, "${source.concatTokens()}" is an expression`;
      input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
      return true;
    }
    return check(sourceType, targetType && target && typeOfTarget(target, targetType, input));
  };
}

function prepare(node: ExpressionNode | StatementNode, argument: ExpressionNode | undefined,
                 calculation: LosslessCalculation | undefined, input: SyntaxInput): ExactCheck {
  calculation?.sources.forEach(s => operandTypes.set(s, undefined));
  const before = input.issues.length;

  return (argumentType, targetType) => {
    if (argument === undefined || input.issues.length > before) {
      // the argument has errors of its own
      return false;
    }
    return checkExact(node, argument, calculation, argumentType, targetType, input);
  };
}

/** "EXACT type( operand )" is a lossless assignment, "EXACT type( calculation )" a lossless calculation. Reports what
 * is a syntax error whatever the value, returns true if reported */
function checkExact(node: ExpressionNode | StatementNode, argument: ExpressionNode, calculation: LosslessCalculation | undefined,
                    argumentType: AbstractType | undefined, targetType: AbstractType | undefined, input: SyntaxInput): boolean {
  if (calculation !== undefined) {
    let message: string | undefined = undefined;
    const types = [...calculation.sources.map(s => operandTypes.get(s)), targetType];
    if (calculation.notAllowed !== undefined) {
      message = `EXACT, ${calculation.notAllowed} cannot be used in a lossless calculation`;
    } else if (types.some(isFloat)) {
      message = "EXACT, type f cannot be used in a lossless calculation, neither as operand nor as target";
    } else if (types.some(isFixedHex)) {
      message = "EXACT, type x cannot be used in a lossless calculation, neither as operand nor as target";
    }
    if (message !== undefined) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return true;
    }
    return false;
  } else if (argumentType === undefined || targetType === undefined) {
    return false;
  }

  const inferred = node.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() === "#"
    ? targetsOfExact.get(node) : undefined;
  const target = inferred?.type ?? targetType;
  const targetNode = inferred?.node ?? node.findDirectExpression(Expressions.Target);
  const source = typeOfStructureSubstring(argument, argumentType, input);
  const structures = isVariableSubstring(argument, source, input) === false
    && isVariableSubstring(targetNode, target, input) === false
    && forbiddenStructure(source, target, new TypeUtils(input.scope));
  if (structures
      || (calculationOf(argument, input).bit === false && forbidden(genericIfLengthUnknown(source, argument, input), target))) {
    const message = `EXACT, ${describe(source)} cannot be converted losslessly to ${describe(target)}`;
    input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    return true;
  }
  return false;
}

function describe(type: AbstractType): string {
  return type.toText(0).replace(/```/g, "");
}
