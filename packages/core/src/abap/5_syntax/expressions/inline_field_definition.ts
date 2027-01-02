import {ExpressionNode, StatementNode} from "../../nodes";
import {TypedIdentifier, IdentifierMeta} from "../../types/_typed_identifier";
import {Source} from "./source";
import {inferredType} from "./_substring";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import * as Expressions from "../../2_statements/expressions";
import {AbstractType} from "../../types/basic/_abstract_type";
import {BasicTypes} from "../basic_types";
import {UnknownType} from "../../types/basic/unknown_type";
import {ReferenceType} from "../_reference";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {VoidType} from "../../types/basic";

export class InlineFieldDefinition {
  public static runSyntax(
    node: ExpressionNode | StatementNode,
    input: SyntaxInput,
    targetType?: AbstractType): AbstractType | undefined {

    let type: AbstractType | undefined = undefined;

    const field = (node.findDirectExpression(Expressions.Field)
      || node.findDirectExpression(Expressions.FieldSymbol))?.getFirstToken();
    if (field === undefined) {
      return undefined;
    }

    const source = node.findDirectExpression(Expressions.Source);
    if (source) {
      checkParenthesizedOperand(source, input);
      type = inferredType(Source.runSyntax(source, input), source);
    }
    const typeName = node.findDirectExpression(Expressions.TypeName);
    if (typeName) {
      type = new BasicTypes(input).parseType(typeName);
    }
    if (targetType !== undefined) {
      type = targetType;
    }
    if (type === undefined) {
      type = new UnknownType("InlineFieldDefinition, fallback");
    }

    const name = field.getStr();
    const message = input.scope.checkLocalName(name, type);
    if (message !== undefined) {
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return VoidType.get(CheckSyntaxKey);
    }
    type = input.scope.findLocalNameType(name) ?? type;

    const identifier = new TypedIdentifier(field, input.filename, type, [IdentifierMeta.InlineDefinition]);
    input.scope.addReference(field, identifier, ReferenceType.DataWriteReference, input.filename);
    input.scope.addIdentifier(identifier);

    return type;
  }
}
