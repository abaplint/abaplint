import * as Expressions from "../abap/2_statements/expressions";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {ExpressionNode} from "../abap/nodes";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {IntegerType, StringType} from "../abap/types/basic";

// built-in functions that always return a string, whatever their arguments
const stringResult = new Set([
  "BOOLC", "CONCAT_LINES_OF", "CONDENSE", "ESCAPE", "FROM_MIXED", "INSERT", "REPEAT", "REPLACE",
  "REVERSE", "SEGMENT", "SHIFT_LEFT", "SHIFT_RIGHT", "SUBSTRING", "SUBSTRING_AFTER", "SUBSTRING_BEFORE",
  "SUBSTRING_FROM", "SUBSTRING_TO", "TO_LOWER", "TO_MIXED", "TO_UPPER", "TRANSLATE"]);
// built-in functions that always return an i
const integerResult = new Set([
  "CHARLEN", "COUNT", "COUNT_ANY_NOT_OF", "COUNT_ANY_OF", "DBMAXLEN", "DISTANCE", "FIND", "FIND_ANY_NOT_OF",
  "FIND_ANY_OF", "FIND_END", "LINES", "NUMOFCHAR", "STRLEN", "XSTRLEN"]);

/** The result type of a call to a built-in function whose result type does not depend on its arguments,
 *  undefined for anything else, e.g. abs( ) or xsdbool( ), or a method of the same name */
export function builtinResultType(chain: ExpressionNode, scope: ISpaghettiScopeNode): AbstractType | undefined {
  const children = chain.getChildren();
  if (children.length !== 1 || !(children[0].get() instanceof Expressions.MethodCall)) {
    return undefined;
  }
  const name = (children[0] as ExpressionNode).findDirectExpression(Expressions.MethodName)?.getFirstToken();
  if (name === undefined) {
    return undefined;
  }
  const isBuiltin = scope.getData().references.some(reference =>
    reference.referenceType === ReferenceType.BuiltinMethodReference
    && reference.position.getStart().equals(name.getStart()));
  if (isBuiltin === false) {
    return undefined;
  }

  const upper = name.getStr().toUpperCase();
  if (stringResult.has(upper)) {
    return StringType.get();
  } else if (integerResult.has(upper)) {
    return IntegerType.get();
  }
  return undefined;
}
