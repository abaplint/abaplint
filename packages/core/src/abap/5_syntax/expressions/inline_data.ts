import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {TypedIdentifier, IdentifierMeta} from "../../types/_typed_identifier";
import {CGenericType, CharacterType, CLikeType, CSequenceType, IntegerType, PackedType, StringType, UnknownType, VoidType, XSequenceType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {ReferenceType} from "../_reference";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkReservedName} from "../_reserved_names";
import {inlineAsSubstring} from "../_inline_substring";
import {Target} from "./target";

export class InlineData {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, type: AbstractType | undefined): void {
    const substring = inlineAsSubstring(node, input);
    if (substring) {
      Target.runSyntax(substring, input);
      return;
    }

    const token = node.findFirstExpression(Expressions.TargetField)?.getFirstToken();
    if (token && token.getStr().length > 30) {
      const message = "DATA name too long, " + token.getStr();
      input.issues.push(syntaxIssue(input, token, message));
    }
    checkReservedName(token, input);
    if (token && type) {
      if (type instanceof CSequenceType || type instanceof CLikeType) {
        type = StringType.get();
      } else if (type instanceof XSequenceType) {
        type = StringType.get();
      } else if (type instanceof CGenericType) {
        const message = "InlineData, generic type C cannot be used for inferred type";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }

      if (type.isGeneric()) {
        const message = "DATA definition cannot be generic, " + type.constructor.name;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        type = VoidType.get(CheckSyntaxKey);
      }

      const identifier = new TypedIdentifier(token, input.filename, this.stripDerivedFromConstant(type), this.meta(node));
      input.scope.addIdentifier(identifier);
      input.scope.addReference(token, identifier, ReferenceType.DataWriteReference, input.filename);
    } else if (token) {
      const message = "InlineData, could not determine type for \"" + token.getStr() + "\"";
      const identifier = new TypedIdentifier(token, input.filename, new UnknownType(message), this.meta(node));
      input.scope.addIdentifier(identifier);
      input.scope.addReference(token, identifier, ReferenceType.DataWriteReference, input.filename);
    }
  }

  // a variable declared with FINAL( ) cannot be changed after the declaration
  private static meta(node: ExpressionNode): IdentifierMeta[] {
    if (node.getFirstToken().getStr().toUpperCase() === "FINAL") {
      return [IdentifierMeta.InlineDefinition, IdentifierMeta.ReadOnly];
    }
    return [IdentifierMeta.InlineDefinition];
  }

  // The inferred type is taken from the source expression, which might be a literal.
  // The variable itself is not a constant, so the relaxations that apply to literals
  // must not be inherited, eg. a "c" variable is not assignable to a "string" parameter
  private static stripDerivedFromConstant(type: AbstractType): AbstractType {
    const data = type.getAbstractTypeData();
    if (data?.derivedFromConstant !== true) {
      return type;
    }
    const {derivedFromConstant, ...rest} = data;
    if (type instanceof CharacterType) {
      return new CharacterType(type.getLength(), rest);
    } else if (type instanceof IntegerType) {
      return IntegerType.get(rest, type.getBytes());
    } else if (type instanceof StringType) {
      return StringType.get(rest);
    } else if (type instanceof PackedType) {
      return new PackedType(type.getLength(), type.getDecimals(), rest);
    }
    return type;
  }
}