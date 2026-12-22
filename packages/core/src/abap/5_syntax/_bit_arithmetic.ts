import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../nodes";
import {BuiltInCall} from "./_builtin_call";
import {constructors} from "./_parenthesized_operand";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";

/** what is used in a calculation, including its operands in parentheses, but not the arguments of functions, methods
 * and constructor expressions, which are calculations of their own */
export type Calculation = {
  /** a bit operator, BIT-NOT, bit-set( ) or boolx( ) */
  bit: boolean,
  /** an arithmetic operator or a leading sign */
  arithmetic: boolean,
  /** the arithmetic operators of the calculation, upper case */
  operators: string[],
  /** the sources that are part of the calculation */
  sources: ExpressionNode[],
};

// built-in functions that are parsed as part of a source, "bit-set" starts with the token "BIT"
const functions = new Set(["BIT", "BOOLX", "BOOLC", "XSDBOOL"]);

// operands of a calculation that is reported as a whole, they are not reported again
const operands = new WeakSet<ExpressionNode>();

function collect(source: ExpressionNode, input: SyntaxInput, result: Calculation): void {
  result.sources.push(source);

  const children = source.getChildren();
  let leading = true;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child instanceof TokenNode) {
      const text = child.getFirstToken().getStr().toUpperCase();
      if (leading === true && (text === "-" || text === "+")) {
        result.arithmetic = true;
        continue;
      }
      leading = false;
      if (text === "&&" || text === "&") {
        // the operands of a concatenation are calculations of their own
        return;
      } else if (text === "BIT" && children[i + 2]?.concatTokens().toUpperCase() === "NOT") {
        // "BIT-NOT" is lexed as three tokens, as is the function "bit-set"
        result.bit = true;
        i += 2;
      } else if (functions.has(text) || constructors.has(text)) {
        // parsed as part of the source, skip the arguments
        if (text === "BIT" || text === "BOOLX") {
          result.bit = true;
        }
        while (i < children.length - 1 && children[i].concatTokens() !== ")") {
          i++;
        }
      }
      continue;
    }

    leading = false;
    const get = child.get();
    if (get instanceof Expressions.ArithOperator) {
      const operator = child.concatTokens().toUpperCase();
      if (operator.startsWith("BIT-")) {
        result.bit = true;
      } else {
        result.arithmetic = true;
        result.operators.push(operator);
      }
    } else if (get instanceof Expressions.Source) {
      collect(child, input, result);
    } else if (get instanceof Expressions.MethodCallChain) {
      // boolx( ) parsed as a method call
      const call = BuiltInCall.fromChain(child, input);
      if (call !== undefined && BuiltInCall.callName(call)?.toUpperCase() === "BOOLX") {
        result.bit = true;
      }
    }
  }
}

export function calculationOf(source: ExpressionNode, input: SyntaxInput): Calculation {
  const calculation: Calculation = {bit: false, arithmetic: false, operators: [], sources: []};
  collect(source, input, calculation);
  return calculation;
}

function report(source: ExpressionNode, input: SyntaxInput): void {
  const message = "Bit operations cannot be combined with an arithmetic calculation";
  input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
}

/** Bit operations and arithmetic calculations are not expected to be possible in the same expression,
 * "1 + bit-set( 1 )", "- BIT-NOT x" or "( x BIT-AND y ) * 2", whatever the type of the target is.
 * Returns true if the source is, or is part of, such an expression, which is reported once */
export function checkBitArithmetic(source: ExpressionNode, input: SyntaxInput): boolean {
  if (operands.has(source)) {
    return true;
  } else if (source.getChildren().length === 1) {
    return false;
  }

  const calculation = calculationOf(source, input);
  if (calculation.bit === false || calculation.arithmetic === false) {
    return false;
  }

  calculation.sources.slice(1).forEach(s => operands.add(s));
  report(source, input);
  return true;
}

/** The source of a calculation assignment is an operand, "x += bit-set( 1 )". Returns true if reported, here or by
 * checkBitArithmetic */
export function checkBitCalculationAssignment(source: ExpressionNode, input: SyntaxInput): boolean {
  const calculation = calculationOf(source, input);
  if (calculation.bit === true && calculation.arithmetic === false) {
    report(source, input);
  }
  return calculation.bit;
}
