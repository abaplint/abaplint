import {ExpressionNode, StatementNode} from "../../nodes";
import {TypedIdentifier, IdentifierMeta} from "../../types/_typed_identifier";
import {NGenericType, PGenericType, UnknownType, VoidType, XGenericType} from "../../types/basic";
import {BasicTypes} from "../basic_types";
import * as Expressions from "../../2_statements/expressions";
import {Default} from "./default";
import {CGenericType} from "../../types/basic/cgeneric_type";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";

/** the errors of the DEFAULT additions, by parameter */
export type DefaultErrors = ReadonlyMap<ExpressionNode, string>;

export class MethodParam {
  /** "VALUE( name )", the name of a parameter can also be "value" */
  public static isPassByValue(param: ExpressionNode): boolean {
    // "!" is the identifier escape, generated code has eg. "IMPORTING !VALUE(iv_foo)"
    const first = param.getFirstToken().getStr().toUpperCase();
    return (first === "VALUE" || first === "!VALUE")
      && param.getChildren()[1]?.getFirstToken().getStr() === "(";
  }

  /** DEFAULT does not see the parameters of the same method or event, unlike LIKE,
   * so call this before any of them is added to the scope. Returns the errors, for runSyntax( ) */
  public static runDefaults(node: StatementNode, input: SyntaxInput): DefaultErrors {
    const errors = new Map<ExpressionNode, string>();
    for (const param of node.findAllExpressions(Expressions.MethodParam)) {
      const def = param.findDirectExpression(Expressions.TypeParam)?.findDirectExpression(Expressions.Default);
      if (def === undefined) {
        continue;
      }
      try {
        Default.runSyntax(def, input);
      } catch (e) {
        errors.set(param, e.toString());
      }
    }
    return errors;
  }

  public static runSyntax(node: ExpressionNode, input: SyntaxInput, meta: IdentifierMeta[], defaultErrors: DefaultErrors): TypedIdentifier {
    const name = node.findDirectExpression(Expressions.MethodParamName);
    if (name === undefined) {
      throw new AssertError("MethodParam, todo, handle pass by value and reference");
    }

    const type = node.findDirectExpression(Expressions.TypeParam);
    if (type === undefined) {
      throw new AssertError("MethodParam, unexpected structure");
    }

    const defaultError = defaultErrors.get(node);
    if (defaultError !== undefined) {
      return new TypedIdentifier(name.getFirstToken(), input.filename, new UnknownType(defaultError), meta);
    }

    const concat = type.concatTokens().toUpperCase().replace(/^TYPE !/, "TYPE ");
    if (concat === "TYPE C" || concat.startsWith("TYPE C ")) {
      return new TypedIdentifier(name.getFirstToken(), input.filename, CGenericType.get(), meta);
    } else if (concat === "TYPE X" || concat.startsWith("TYPE X ")) {
      return new TypedIdentifier(name.getFirstToken(), input.filename, XGenericType.get(), meta);
    } else if (concat === "TYPE P" || concat.startsWith("TYPE P ")) {
      return new TypedIdentifier(name.getFirstToken(), input.filename, PGenericType.get(), meta);
    } else if (concat === "TYPE N" || concat.startsWith("TYPE N ")) {
      return new TypedIdentifier(name.getFirstToken(), input.filename, NGenericType.get(), meta);
    }

    let found;
    try {
      found = new BasicTypes(input).parseType(type);
    } catch (e) {
      input.issues.push(syntaxIssue(input, type.getFirstToken(), e instanceof Error ? e.message : String(e)));
      return new TypedIdentifier(name.getFirstToken(), input.filename, VoidType.get(CheckSyntaxKey), meta);
    }
    if (found) {
      return new TypedIdentifier(name.getFirstToken(), input.filename, found, meta);
    } else {
      return new TypedIdentifier(name.getFirstToken(), input.filename, new UnknownType("method param, todo"), meta);
    }
  }
}
