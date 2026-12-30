import * as Expressions from "../abap/2_statements/expressions";
import {ReferenceType} from "../abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../abap/5_syntax/_spaghetti_scope";
import {ExpressionNode} from "../abap/nodes";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {BuiltIn} from "../abap/5_syntax/_builtin";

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
  return isBuiltin ? BuiltIn.fixedResultType(name.getStr()) : undefined;
}
