import {ExpressionNode} from "../../nodes";
import {DecFloat16Type, DecFloat34Type, DecFloatType, FloatingPointType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {BuiltIn, BuiltinFloatingPoint, BuiltInMethod} from "../_builtin";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {Source} from "./source";

/** The trigonometric and hyperbolic functions, "sin( )", have no decimal floating point variant, so the argument
 * cannot be a decimal floating point number, "sin( d16 )", nor a calculation with one, "sin( d16 + 1 )". An
 * argument whose type is only known at runtime is fine, "sin( <any> )" or "sin( abs( <any> ) )".
 * Returns true if reported */
export function checkBinaryFloatingArgument(call: ExpressionNode, type: AbstractType | undefined, method: BuiltInMethod,
                                            input: SyntaxInput): boolean {
  if (BuiltIn.floatingPoint(method.getName()) !== BuiltinFloatingPoint.Binary || isDecimal(type) === false) {
    return false;
  }
  const message = `${method.getName().toLowerCase()}( ) cannot be used with a decimal floating point argument`;
  input.issues.push(syntaxIssue(input, call.getFirstToken(), message));
  return true;
}

function isDecimal(type: AbstractType | undefined): boolean {
  return type instanceof DecFloat16Type
    || (type instanceof DecFloat34Type && Source.isRuntimeCalculationType(type) === false)
    || type instanceof DecFloatType
    // the dictionary types of length 16 cannot be told apart from FLTP
    || (type instanceof FloatingPointType && type.getLength() === 34);
}
