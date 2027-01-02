import {ExpressionNode} from "../nodes";
import {PackedType} from "../types/basic";
import {AbstractType} from "../types/basic/_abstract_type";
import {BuiltIn} from "./_builtin";
import {BuiltInCall} from "./_builtin_call";
import {isArithmetic, withoutParentheses} from "./_parenthesized_operand";
import {SyntaxInput} from "./_syntax_input";
import {inferredType} from "./expressions/_substring";

/** The type of a data object declared from the source, "DATA(x) = p * 2" or "GROUP BY p * 2 INTO DATA(x)":
 * a packed calculation, or a function like "abs( p )", gives p LENGTH 8 DECIMALS 0, not the type of an operand,
 * for a substring behind a method call see inferredType */
export function declaredType<T extends AbstractType | undefined>(type: T, source: ExpressionNode, input: SyntaxInput): T | AbstractType {
  if (type instanceof PackedType
      && (isArithmetic(withoutParentheses(source), {bit: true}) || isCalculatingFunction(source, input))) {
    return new PackedType(8, 0);
  }
  return inferredType(type, source);
}

/** the source is a call of a built-in function which calculates in the calculation type, "abs( foo )" */
function isCalculatingFunction(source: ExpressionNode, input: SyntaxInput): boolean {
  const call = BuiltInCall.fromSource(source, input);
  return call !== undefined && BuiltIn.getCalculationArguments(BuiltInCall.callName(call)) !== undefined;
}
