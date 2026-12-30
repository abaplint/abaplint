import * as Expressions from "../2_statements/expressions";
import {ExpressionNode, TokenNode} from "../nodes";
import {CharacterType, StringType} from "../types/basic";
import {BuiltIn} from "./_builtin";
import {BuiltInCall} from "./_builtin_call";
import {isArithmetic} from "./_parenthesized_operand";
import {SyntaxInput, syntaxIssue} from "./_syntax_input";

type Nodes = readonly (ExpressionNode | TokenNode)[];

function isSign(node: ExpressionNode | TokenNode | undefined): boolean {
  return node instanceof TokenNode && ["-", "+"].includes(node.getFirstToken().getStr());
}

/** the call of a built-in function with a character-like result the nodes start with, also in parentheses */
function findCall(nodes: Nodes, input: SyntaxInput): ExpressionNode | TokenNode | undefined {
  const first = nodes[0];
  if (first instanceof TokenNode) {
    const text = first.getFirstToken().getStr().toUpperCase();
    if (text === "BOOLC" || text === "XSDBOOL") {
      return first;
    }
    const inner = nodes[1];
    return text === "(" && inner instanceof ExpressionNode && inner.get() instanceof Expressions.Source
      ? findCallInSource(inner, input) : undefined;
  }

  const call = BuiltInCall.fromChain(first, input);
  if (call === undefined || BuiltIn.isPredicate(BuiltInCall.callName(call)) === true) {
    // a predicate function is reported in more specific terms
    return undefined;
  }
  const type = BuiltInCall.returnType(call);
  return type instanceof StringType || type instanceof CharacterType ? call : undefined;
}

function findCallInSource(source: ExpressionNode, input: SyntaxInput): ExpressionNode | TokenNode | undefined {
  // the operands of a calculation are reported by its own source
  return isArithmetic(source, {bit: false}) ? undefined : findCall(source.getChildren(), input);
}

function report(call: ExpressionNode | TokenNode | undefined, input: SyntaxInput): boolean {
  if (call === undefined) {
    return false;
  }
  const name = call instanceof ExpressionNode ? BuiltInCall.callName(call) : call.concatTokens();
  const message = `The result of "${name?.toLowerCase()}" is character-like, the function cannot be used in a calculation`;
  input.issues.push(syntaxIssue(input, call.getFirstToken(), message));
  return true;
}

/** The first operand of an arithmetic expression, "condense( c ) + 1" or "- condense( c )", is not expected to be a
 * built-in function with a character-like result, while a character-like field or method result is converted to a
 * number. Returns true if reported */
export function checkFirstCalculationOperand(source: ExpressionNode, input: SyntaxInput): boolean {
  const children = source.getChildren();
  return report(findCall(children.slice(children.findIndex(c => isSign(c) === false)), input), input);
}

/** The same for the source behind an arithmetic operator, "1 + condense( c )". Returns true if reported */
export function checkNextCalculationOperand(operand: ExpressionNode, input: SyntaxInput): boolean {
  return report(findCallInSource(operand, input), input);
}
