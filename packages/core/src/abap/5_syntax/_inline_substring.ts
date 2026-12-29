import * as Expressions from "../2_statements/expressions";
import {Combi} from "../2_statements/combi";
import {ExpressionNode} from "../nodes";
import {Release} from "../../version";
import {SyntaxInput} from "./_syntax_input";

// "DATA(len)" and "FINAL(len)" are parsed as inline declarations. Per the ABAP keyword documentation,
// if a data object "data" or "final" exists, it is instead a substring access of that data object with
// the length "len", here also "len" is expected to be a data object, else it is still a declaration.
// Returns the operand re-read as a target with a length, undefined if it is an inline declaration
export function inlineAsSubstring(inline: ExpressionNode, input: SyntaxInput): ExpressionNode | undefined {
  if (!(inline.get() instanceof Expressions.InlineData)) {
    return undefined;
  }

  const keyword = inline.getFirstToken().getStr();
  const name = inline.findDirectExpression(Expressions.TargetField);
  const nameToken = name?.getFirstToken();
  if (name === undefined || nameToken === undefined || input.scope.findVariable(keyword) === undefined) {
    return undefined;
  }
  // the length can be a variable with dashes in its name, or a component of a structure
  const found = input.scope.findVariable(name.concatTokens()) ?? input.scope.findVariable(nameToken.getStr());
  if (found === undefined
      // declared by this very statement, eg. SELECT INTO @DATA( x ) declares x before its targets are checked
      || (found.getFilename() === input.filename && found.getStart().equals(nameToken.getStart()))) {
    return undefined;
  }

  // before inline declarations the same tokens are a field with a length
  const nodes = Combi.run(new Expressions.Target(), inline.getAllTokens(), Release.v702);
  const target = nodes?.[0];
  if (nodes?.length !== 1 || !(target instanceof ExpressionNode) || target.findDirectExpression(Expressions.InlineData)) {
    return undefined;
  }
  return target;
}
