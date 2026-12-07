import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {Release, releaseAtLeast} from "../../../version";
import {BuiltIn} from "../_builtin";
import {BuiltInCall} from "../_builtin_call";
import {SyntaxInput} from "../_syntax_input";

/** Before 7.40 an operand of a READ TABLE key or of the WHERE of LOOP, DELETE and MODIFY on an internal table
 *  is not an expression position: a built-in function from 7.02 on is read as a functional method call there,
 *  "method TO_UPPER is unknown" on a system, while functional methods and the older built-in functions like
 *  lines( ) are accepted. Returns the name of the first such built-in function, or undefined */
export function builtinOperandBefore740(operands: readonly ExpressionNode[], input: SyntaxInput): string | undefined {
  if (input.scope.getOpenABAP() || releaseAtLeast(input.scope.getRelease(), Release.v740sp02)) {
    return undefined;
  }
  for (const operand of operands) {
    // a method of the same name hides the built-in function
    const call = BuiltInCall.fromSource(operand, input);
    const name = call === undefined ? undefined : BuiltInCall.callName(call);
    if (name !== undefined && BuiltIn.methods[name.toUpperCase()]?.release !== undefined) {
      return name;
    }
  }
  return undefined;
}

/** the operands of a WHERE condition on an internal table, at any nesting depth */
export function whereOperands(cond: ExpressionNode): ExpressionNode[] {
  const ret: ExpressionNode[] = [];
  for (const compare of cond.findAllExpressionsRecursive(Expressions.ComponentCompare)) {
    ret.push(...compare.findDirectExpressions(Expressions.Source));
  }
  return ret;
}

/** the message for a built-in function as operand in the WHERE of LOOP, DELETE or MODIFY before 7.40 */
export function checkWhereOperands(cond: ExpressionNode, input: SyntaxInput): string | undefined {
  const name = builtinOperandBefore740(whereOperands(cond), input);
  return name === undefined ? undefined : `Built-in function "${name}" cannot be a WHERE operand before 7.40`;
}
