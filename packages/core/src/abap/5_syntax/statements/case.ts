import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Compare} from "../expressions/compare";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {BuiltIn} from "../_builtin";
import {BuiltInCall} from "../_builtin_call";
import {checkOperandParentheses, checkParenthesizedOperand} from "../_parenthesized_operand";
import {LanguageVersion, Release, releaseAtLeast} from "../../../version";

export class Case implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      const type = Source.runSyntax(s, input);
      // "CASE ( a )" is not possible, "CASE ( a + 1 )" is
      if (checkParenthesizedOperand(s, input) === false) {
        checkOperandParentheses([s], input);
      }
      checkCaseOperand(s, input);
      // an arithmetic expression is calculated on its own, the values after WHEN are compared with its result
      if (input.caseOperand && Compare.isArithmetic(s, input) === false) {
        input.caseOperand.type = type;
      }
    }
  }
}

// Before 7.40 SP02 the operands of CASE and WHEN are enhanced functional operand positions: besides
// data objects and functional methods, only built-in functions with exactly one unnamed argument are allowed
export function checkCaseOperand(source: ExpressionNode, input: SyntaxInput): void {
  if (releaseAtLeast(input.scope.getRelease(), Release.v740sp02)
      || input.scope.getLanguageVersion() === LanguageVersion.Cloud
      || input.scope.getOpenABAP()) {
    return;
  }

  // a method of the enclosing class takes precedence over the built-in function
  const call = BuiltInCall.fromSource(source, input);
  const nameToken = call?.findDirectExpression(Expressions.MethodName)?.getFirstToken();
  const name = call === undefined ? undefined : BuiltInCall.callName(call);
  if (nameToken === undefined || name === undefined || BuiltIn.hasUnnamedArgument(name)) {
    return;
  }

  const message = "Built-in function " + name + " not allowed as CASE/WHEN operand before v740sp02";
  input.issues.push(syntaxIssue(input, nameToken, message));
}
