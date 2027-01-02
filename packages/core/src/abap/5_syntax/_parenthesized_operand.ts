import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../nodes";
import {NumericGenericType} from "../types/basic";
import {BuiltIn} from "./_builtin";
import {BuiltInCall} from "./_builtin_call";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";

// the keywords of the constructor expressions that are parsed as part of a source
export const constructors = new Set(["CONV", "VALUE", "COND", "SWITCH", "REDUCE", "REF", "EXACT", "CORRESPONDING", "FILTER"]);

// the source inside the parentheses when the source is exactly "( ... )"
export function parenthesized(source: ExpressionNode): ExpressionNode | undefined {
  const children = source.getChildren();
  if (children.length === 3
      && children[0] instanceof TokenNode && children[0].getFirstToken().getStr() === "("
      && children[1] instanceof ExpressionNode && children[1].get() instanceof Expressions.Source) {
    return children[1];
  }
  return undefined;
}

// the source without any parentheses around it, "( ( i + 1 ) )" gives "i + 1"
export function withoutParentheses(source: ExpressionNode): ExpressionNode {
  const inner = parenthesized(source);
  return inner === undefined ? source : withoutParentheses(inner);
}

export function startsWithParenthesis(source: ExpressionNode): boolean {
  const first = source.getFirstChild();
  return first instanceof TokenNode && first.getFirstToken().getStr() === "(";
}

/** An arithmetic expression or a sign, "i + 1", "- i", not in parentheses. With bit, also a bit expression,
 * "a BIT-AND b" or "BIT-NOT a" */
export function isArithmetic(source: ExpressionNode, options: {bit: boolean}): boolean {
  const children = source.getChildren();
  const first = children[0];
  if (first instanceof TokenNode && ["-", "+"].includes(first.getFirstToken().getStr())) {
    return true;
  }
  // "BIT-NOT" is lexed as three tokens, as is the function "bit-set"
  if (options.bit === true && first instanceof TokenNode && first.getFirstToken().getStr().toUpperCase() === "BIT"
      && children[2]?.concatTokens().toUpperCase() === "NOT") {
    return true;
  }
  return children.some(c => c instanceof ExpressionNode && c.get() instanceof Expressions.ArithOperator
    && (options.bit === true || c.concatTokens().toUpperCase().startsWith("BIT-") === false));
}

// Inside parentheses an operand is a calculation: an arithmetic expression, or a numeric built-in function
// with an argument that is more than a data object, "abs( i + 1 )", "strlen( lcl=>get( ) )"
function isCalculation(source: ExpressionNode, input: SyntaxInput): boolean {
  const operand = withoutParentheses(source);
  if (isArithmetic(operand, {bit: true})) {
    return true;
  }
  const call = BuiltInCall.fromSource(operand, input);
  return call !== undefined
    && BuiltInCall.isNumeric(call)
    && BuiltInCall.callArguments(call).some(a => isComputed(a.source, input));
}

// the argument of a numeric built-in function is more than a data object: a calculation, a method call, a table or
// constructor expression, a numeric built-in function, or a string expression or template with one of these.
// A character-like built-in function is not, "to_upper( lcl=>get( ) )"
function isComputed(source: ExpressionNode, input: SyntaxInput): boolean {
  const operand = withoutParentheses(source);
  if (isArithmetic(operand, {bit: true})) {
    return true;
  }

  for (const child of operand.getChildren()) {
    if (child instanceof TokenNode) {
      const text = child.getFirstToken().getStr().toUpperCase();
      if (constructors.has(text)) {
        return true;
      }
      continue;
    }
    const get = child.get();
    if (get instanceof Expressions.Source) {
      // the operand after "&&"
      if (isComputed(child, input)) {
        return true;
      }
    } else if (get instanceof Expressions.MethodCallChain) {
      const call = BuiltInCall.fromChain(child, input);
      if (call === undefined || child.getChildren().length > 1 || BuiltInCall.isNumeric(call)) {
        return true;
      }
    } else if (get instanceof Expressions.Cast) {
      return true;
    } else if (get instanceof Expressions.FieldChain) {
      if (child.findDirectExpression(Expressions.TableExpression) !== undefined) {
        return true;
      }
    } else if (get instanceof Expressions.StringTemplate) {
      for (const embedded of child.findDirectExpressions(Expressions.StringTemplateSource)) {
        const s = embedded.findDirectExpression(Expressions.Source);
        if (s !== undefined && isComputed(s, input)) {
          return true;
        }
      }
    }
  }
  return false;
}

// In a string template, a constructor expression and as the source of APPEND or INSERT, parentheses are only
// possible around a calculation, "|{ ( i + 1 ) }|", while "|{ ( i ) }|" or "CONV i( ( i ) )" are syntax errors
// Returns true when an issue is reported
export function checkParenthesizedOperand(source: ExpressionNode | TokenNode | undefined, input: SyntaxInput): boolean {
  if (!(source instanceof ExpressionNode) || !(source.get() instanceof Expressions.Source)) {
    return false;
  }
  const inner = parenthesized(source);
  if (inner !== undefined && isCalculation(inner, input) === false) {
    const message = "Parentheses are only allowed around a calculation here";
    input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
    return true;
  }
  return false;
}

// Outside of a calculation, in a comparison or after CASE, a data object as the argument of a numeric function cannot
// be in parentheses, "abs( ( a ) ) = 1", while "abs( ( a ) ) = b + 1" is a calculation. The operands share the
// calculation, so one of them being calculated is enough
export function checkOperandParentheses(operands: readonly ExpressionNode[], input: SyntaxInput): void {
  if (operands.some(o => isCalculationOperand(o, input))) {
    return;
  }

  for (const operand of operands) {
    const call = BuiltInCall.fromSource(withoutParentheses(operand), input);
    const name = call === undefined ? undefined : BuiltInCall.callName(call);
    const parameter = BuiltIn.searchBuiltin(name?.toUpperCase())?.getParameters().getImporting()[0];
    if (call === undefined
        || BuiltIn.hasUnnamedArgument(name) === false
        || !(parameter?.getType() instanceof NumericGenericType)) {
      continue;
    }

    const argument = call.findDirectExpression(Expressions.MethodCallParam)?.findDirectExpression(Expressions.Source);
    const inner = argument === undefined ? undefined : parenthesized(argument);
    if (inner !== undefined && BuiltInCall.isDataObject(withoutParentheses(inner))) {
      const message = `Parentheses around the argument of "${name}" are only allowed in a calculation`;
      input.issues.push(syntaxIssue(input, argument!.getFirstToken(), message));
    }
  }
}

// an arithmetic expression, or a numeric function which is more than a function of a single data object,
// "abs( a + 1 )", "abs( lcl=>get( ) )", "strlen( s && s )" or "ipow( base = a exp = 2 )"
function isCalculationOperand(source: ExpressionNode, input: SyntaxInput): boolean {
  const operand = withoutParentheses(source);
  if (isArithmetic(operand, {bit: false})) {
    return true;
  }

  const call = BuiltInCall.fromSource(operand, input);
  if (call === undefined || BuiltInCall.isNumeric(call) === false) {
    return false;
  }
  const argument = call.findDirectExpression(Expressions.MethodCallParam)?.findDirectExpression(Expressions.Source);
  return argument === undefined || BuiltInCall.isDataObject(withoutParentheses(argument)) === false;
}

// An operand of "&&" cannot be in parentheses, "( s ) && s" or "s && ( s )", not even around a calculation
export function checkConcatenationParentheses(source: ExpressionNode, input: SyntaxInput): void {
  const children = source.getChildren();
  const index = children.findIndex(c => c instanceof TokenNode && c.getFirstToken().getStr() === "&&");
  if (index < 0) {
    return;
  }
  const message = "Parentheses not allowed around an operand of &&";
  if (startsWithParenthesis(source)) {
    input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
  }
  // an operand after "&&" that is followed by another "&&" is reported by its own source
  const after = children[index + 1];
  if (after instanceof ExpressionNode
      && after.get() instanceof Expressions.Source
      && startsWithParenthesis(after)
      && after.findDirectTokenByText("&&") === undefined) {
    input.issues.push(syntaxIssue(input, after.getFirstToken(), message));
  }
}
