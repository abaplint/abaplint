import * as Expressions from "../abap/2_statements/expressions";
import {ABAPFile} from "../abap/abap_file";
import {ExpressionNode, TokenNode} from "../abap/nodes";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {Constant as ConstantSyntax} from "../abap/5_syntax/expressions/constant";
import {IdentifierMeta} from "../abap/types/_typed_identifier";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {MethodDefinition} from "../abap/types";
import {DateType, DecFloat16Type, DecFloat34Type, FloatType, Integer8Type, IntegerType, PackedType, StringType,
  TimeType} from "../abap/types/basic";
import {Position} from "../position";
import {chainType, findTypedIdentifier, typedIdentifierAt} from "./_type_lookup";
import {constantValue, ILiteral} from "./_literal";
import {elementaryType} from "./_conversion";
import {builtinResultType} from "./_builtin_result";
import {identicalTypes} from "./_procedure_analysis";

/** An operand of a comparison or calculation, or an actual parameter */
export interface IOperand {
  start: Position;
  end: Position;
  /** elementary, undefined if it is not known */
  type: AbstractType | undefined;
  /** set for literals only */
  literal: ILiteral | undefined;
  /** a literal in backquotes */
  isString: boolean;
  /** the result of a calculation with type p, the number of decimals is not known */
  packedResult: boolean;
  /** set for a date or time, and for the result of "date + 1", which has the type i but still is a date */
  date: DateType | TimeType | undefined;
}

export interface ICalculation {
  operands: IOperand[];
  /** there is a "**" */
  power: boolean;
  result: IOperand;
  /** the operands of the first operator that makes no sense for a date or time, like "date * 2" */
  invalidDate: [IOperand, IOperand] | undefined;
}

export function dateOrTime(type: AbstractType | undefined): DateType | TimeType | undefined {
  return type instanceof DateType || type instanceof TimeType ? type : undefined;
}

/** a date or time is a number of days or seconds in a calculation */
export function asNumber(operand: IOperand): IOperand {
  return operand.date === undefined ? operand : {...operand, type: IntegerType.get(), date: undefined};
}

interface ISplit {
  head: readonly (ExpressionNode | TokenNode)[];
  operator: string | undefined;
  rest: ExpressionNode | undefined;
}

/** The elementary types of the operands in a file, for data objects, literals, CONV and other constructor expressions,
 * functional method calls, built-in functions with a fixed result type, string expressions and calculations */
export class OperandTypes {
  private readonly file: ABAPFile;
  private readonly spaghetti: ISpaghettiScope;

  public constructor(file: ABAPFile, spaghetti: ISpaghettiScope) {
    this.file = file;
    this.spaghetti = spaghetti;
  }

  /** the operand that is the whole Source */
  public operand(source: ExpressionNode): IOperand {
    const split = this.split(source);
    if (split.operator === undefined) {
      // with the sign in front
      return {...this.headOperand(split.head), start: source.getFirstToken().getStart()};
    }
    const isText = split.operator === "&&" || split.operator === "&";
    const calculation = isText ? undefined : this.calculation(source);
    const type = isText ? StringType.get() : this.calculationType(calculation);
    return {
      start: source.getFirstToken().getStart(),
      end: source.getLastToken().getEnd(),
      type,
      literal: undefined,
      isString: false,
      packedResult: type instanceof PackedType,
      date: type instanceof IntegerType ? calculation?.result.date : undefined,
    };
  }

  /** the operands of a calculation, also the ones in parentheses, but not the exponents. Undefined if the source is no
   * calculation. The sources that are part of the calculation are added to the set */
  public calculation(source: ExpressionNode, parts = new Set<ExpressionNode>()): ICalculation | undefined {
    const operands: IOperand[] = [];
    // the operands and operators of this level, with the result of a calculation in parentheses as one operand
    const terms: IOperand[] = [];
    const operators: string[] = [];
    let invalidDate: [IOperand, IOperand] | undefined = undefined;
    let power = false;
    let current: ExpressionNode | undefined = source;
    let isExponent = false;
    let found = false;
    while (current !== undefined) {
      const split: ISplit = this.split(current);
      if (split.operator !== undefined && /^(BIT-|&)/.test(split.operator)) {
        return undefined;
      }
      found = found || split.operator !== undefined;
      if (isExponent === false) {
        const inner = this.parenthesized(split.head);
        const nested = inner ? this.calculation(inner, parts) : undefined;
        if (inner && nested) {
          parts.add(inner);
          operands.push(...nested.operands);
          power = power || nested.power;
          invalidDate = invalidDate ?? nested.invalidDate;
          terms.push(nested.result);
        } else {
          const operand = this.headOperand(split.head);
          operands.push(operand);
          terms.push(operand);
        }
        const term = terms[terms.length - 1];
        if (term.date !== undefined && this.isNegated(current)) {
          // "- date" is "0 - date"
          invalidDate = invalidDate ?? [{...term, type: IntegerType.get(), date: undefined}, term];
          terms[terms.length - 1] = {...term, type: IntegerType.get(), date: undefined};
        }
      } else {
        terms.push(this.headOperand(split.head));
      }
      if (split.operator !== undefined) {
        operators.push(split.operator);
      }
      isExponent = split.operator === "**";
      power = power || isExponent;
      if (split.rest) {
        parts.add(split.rest);
      }
      current = split.rest;
    }
    if (found === false) {
      return undefined;
    }

    for (const level of [["**"], ["*", "/", "DIV", "MOD"], ["+", "-"]]) {
      for (let i = 0; i < operators.length;) {
        if (level.includes(operators[i]) === false) {
          i++;
          continue;
        }
        const [left, right] = [terms[i], terms[i + 1]];
        if (invalidDate === undefined && this.isInvalidDate(left, operators[i], right)) {
          invalidDate = [left, right];
        }
        terms.splice(i, 2, this.combine(left, operators[i], right));
        operators.splice(i, 1);
      }
    }
    return {operands, power, result: terms[0], invalidDate};
  }

  /** A number of days or seconds can be added to a date or time and subtracted from it, and the difference of two dates
   * or two times is a number. Everything else makes no sense. False if one of the types is not known */
  public isInvalidDate(left: IOperand, operator: string, right: IOperand): boolean {
    if (left.type === undefined || right.type === undefined || (left.date ?? right.date) === undefined) {
      return false;
    }
    switch (operator) {
      case "**":
        return false;
      case "+":
        return left.date !== undefined && right.date !== undefined;
      case "-":
        return left.date === undefined || (right.date !== undefined && identicalTypes(left.date, right.date) === false);
      default:
        return true;
    }
  }

  /** the type of the parts of a target or a field chain, undefined if it is not known statically */
  public typeOfChain(children: readonly (ExpressionNode | TokenNode)[]): AbstractType | undefined {
    const start = children[0].getFirstToken().getStart();
    if (children.length === 1
        && findTypedIdentifier(start, this.spaghetti, this.file)?.getMeta().includes(IdentifierMeta.GenericLength)) {
      // a field symbol TYPE c, n, x or p
      return undefined;
    }
    return chainType(children, this.spaghetti.lookupPosition(start, this.file.getFilename()), true);
  }

  /** the type of a Source, also of structures, tables and references. Undefined for calculations and string expressions,
   * and if it is not known statically */
  public typeOf(source: ExpressionNode): AbstractType | undefined {
    const split = this.split(source);
    if (split.operator !== undefined) {
      return undefined;
    }
    const inner = this.parenthesized(split.head);
    const first = split.head[0];
    if (inner !== undefined) {
      return this.typeOf(inner);
    } else if (first instanceof ExpressionNode && first.get() instanceof Expressions.Constant) {
      return ConstantSyntax.runSyntax(first);
    }
    return this.headType(split.head);
  }

////////////////////////////////////////

  /** the result of an operator, only used to follow the dates: the type is i, or undefined if it is not known */
  private combine(left: IOperand, operator: string, right: IOperand): IOperand {
    const isKnown = operator !== "**" && left.type !== undefined && right.type !== undefined;
    let date: DateType | TimeType | undefined = undefined;
    if (operator === "+" && (left.date === undefined || right.date === undefined)) {
      date = left.date ?? right.date;
    } else if (operator === "-" && right.date === undefined) {
      date = left.date;
    }
    return {
      start: left.start,
      end: right.end,
      type: isKnown ? IntegerType.get() : undefined,
      literal: undefined,
      isString: false,
      packedResult: false,
      date,
    };
  }

  private isNegated(source: ExpressionNode): boolean {
    const first = source.getChildren()[0];
    return first instanceof TokenNode && first.concatTokens() === "-";
  }

  /** "a + b * c" is a, the operator + and the source "b * c" */
  private split(source: ExpressionNode): ISplit {
    const children = source.getChildren();
    let first = 0;
    while (children[first] instanceof TokenNode && /^([+-]|BIT-NOT)$/i.test(children[first].concatTokens())) {
      first++;
    }
    const operator = children[children.length - 2];
    const rest = children[children.length - 1];
    if (children.length - first >= 3
        && rest instanceof ExpressionNode
        && rest.get() instanceof Expressions.Source
        && (operator.get() instanceof Expressions.ArithOperator || /^&&?$/.test(operator.concatTokens()))) {
      return {head: children.slice(first, -2), operator: operator.concatTokens().toUpperCase(), rest};
    }
    return {head: children.slice(first), operator: undefined, rest: undefined};
  }

  /** the source in "( source )" */
  private parenthesized(head: readonly (ExpressionNode | TokenNode)[]): ExpressionNode | undefined {
    const inner = head[1];
    return head.length === 3 && head[0].concatTokens() === "(" && inner instanceof ExpressionNode ? inner : undefined;
  }

  private headOperand(head: readonly (ExpressionNode | TokenNode)[]): IOperand {
    const ret: IOperand = {
      start: head[0].getFirstToken().getStart(),
      end: head[head.length - 1].getLastToken().getEnd(),
      type: undefined,
      literal: undefined,
      isString: false,
      packedResult: false,
      date: undefined,
    };

    const inner = this.parenthesized(head);
    const first = head[0];
    if (inner !== undefined) {
      const operand = this.operand(inner);
      ret.type = operand.type;
      ret.literal = operand.literal;
      ret.isString = operand.isString;
      ret.packedResult = operand.packedResult;
      ret.date = operand.date;
    } else if (first instanceof ExpressionNode && first.get() instanceof Expressions.Constant) {
      ret.literal = constantValue(first);
      ret.isString = first.concatTokens().startsWith("`");
      ret.type = ret.literal ? elementaryType(ConstantSyntax.runSyntax(first)) : undefined;
    } else {
      ret.type = elementaryType(this.headType(head));
      ret.date = dateOrTime(ret.type);
    }
    return ret;
  }

  private headType(head: readonly (ExpressionNode | TokenNode)[]): AbstractType | undefined {
    const first = head[0];
    if (first instanceof TokenNode) {
      // CONV, EXACT, COND, SWITCH and REDUCE, the other ones have no elementary type
      const type = head[1]?.get() instanceof Expressions.TypeNameOrInfer ? head[1].getFirstToken().getStart() : undefined;
      return type === undefined ? undefined
        : typedIdentifierAt(this.spaghetti.lookupPosition(type, this.file.getFilename()), type, [ReferenceType.InferredType])?.getType();
    } else if (first.get() instanceof Expressions.FieldChain) {
      return /^abap_(true|false|undefined)$/i.test(first.concatTokens())
        ? undefined : this.typeOfChain([...first.getChildren(), ...head.slice(1)]);
    } else if (head.length !== 1) {
      return undefined;
    } else if (first.get() instanceof Expressions.StringTemplate) {
      return StringType.get();
    } else if (first.get() instanceof Expressions.MethodCallChain) {
      return this.callType(first);
    }
    return undefined;
  }

  private callType(chain: ExpressionNode): AbstractType | undefined {
    const children = chain.getChildren();
    const call = children[children.length - 1];
    const name = call instanceof ExpressionNode && call.get() instanceof Expressions.MethodCall
      ? call.findDirectExpression(Expressions.MethodName)?.getFirstToken() : undefined;
    if (name === undefined) {
      return undefined;
    }
    const scope = this.spaghetti.lookupPosition(name.getStart(), this.file.getFilename());
    for (const r of scope?.getData().references ?? []) {
      if (r.referenceType === ReferenceType.MethodReference
          && r.resolved instanceof MethodDefinition
          && r.position.getStart().equals(name.getStart())) {
        return r.resolved.getParameters().getReturning()?.getType();
      }
    }
    return scope ? builtinResultType(chain, scope) : undefined;
  }

  /** the type of the result, undefined if the operands do not have the same type, or if it is not known */
  private calculationType(calculation: ICalculation | undefined): AbstractType | undefined {
    if (calculation === undefined || calculation.power === true) {
      return undefined;
    }
    let type: AbstractType | undefined = undefined;
    for (const operand of calculation.operands.map(asNumber)) {
      if (operand.literal?.integer === true) {
        continue;
      } else if (operand.type === undefined || operand.literal !== undefined) {
        return undefined;
      } else if (type !== undefined && identicalTypes(type, operand.type) === false) {
        return undefined;
      }
      type = operand.type;
    }
    if (type === undefined || type instanceof IntegerType) {
      return IntegerType.get();
    } else if (type instanceof PackedType) {
      return new PackedType(16, 0);
    }
    const keeps = [Integer8Type, FloatType, DecFloat16Type, DecFloat34Type];
    return keeps.some(k => type instanceof k) ? type : undefined;
  }

}
