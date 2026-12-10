import {ExpressionNode} from "../../nodes";
import {TypedIdentifier, IdentifierMeta} from "../../types/_typed_identifier";
import {NGenericType, PGenericType, UnknownType, VoidType, XGenericType} from "../../types/basic";
import {BasicTypes} from "../basic_types";
import * as Expressions from "../../2_statements/expressions";
import {Default} from "./default";
import {CGenericType} from "../../types/basic/cgeneric_type";
import {AbstractType} from "../../types/basic/_abstract_type";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";

/** a void type written as "TYPE name": the name is still the type, keep it as the qualified name */
export function namedVoid(found: AbstractType | undefined, type: ExpressionNode): AbstractType | undefined {
  if (!(found instanceof VoidType) || found.getQualifiedName() !== undefined || type.getChildren().length !== 2) {
    return found;
  }
  const typeName = type.getChildren()[1].concatTokens();
  if (typeName.toUpperCase() !== found.getVoided()?.toUpperCase()) {
    return found;
  }
  return VoidType.get(found.getVoided(), typeName);
}

export class MethodParam {
  /** "VALUE( name )", the name of a parameter can also be "value" */
  public static isPassByValue(param: ExpressionNode): boolean {
    // "!" is the identifier escape, generated code has eg. "IMPORTING !VALUE(iv_foo)"
    const first = param.getFirstToken().getStr().toUpperCase();
    return (first === "VALUE" || first === "!VALUE")
      && param.getChildren()[1]?.getFirstToken().getStr() === "(";
  }

  public static runSyntax(node: ExpressionNode, input: SyntaxInput, meta: IdentifierMeta[]): TypedIdentifier {
    const name = node.findDirectExpression(Expressions.MethodParamName);
    if (name === undefined) {
      throw new AssertError("MethodParam, todo, handle pass by value and reference");
    }

    const type = node.findDirectExpression(Expressions.TypeParam);
    if (type === undefined) {
      throw new AssertError("MethodParam, unexpected structure");
    }

    const def = type.findDirectExpression(Expressions.Default);
    if (def) {
      try {
        Default.runSyntax(def, input);
      } catch (e) {
        return new TypedIdentifier(name.getFirstToken(), input.filename, new UnknownType(e.toString()), meta);
      }
    }

    const concat = type.concatTokens().toUpperCase();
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
    found = namedVoid(found, type);
    if (found) {
      return new TypedIdentifier(name.getFirstToken(), input.filename, found, meta);
    } else {
      return new TypedIdentifier(name.getFirstToken(), input.filename, new UnknownType("method param, todo"), meta);
    }
  }
}
