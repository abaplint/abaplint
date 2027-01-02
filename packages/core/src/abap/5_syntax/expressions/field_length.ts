import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {ReferenceType} from "../_reference";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {UTCLongType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {constantNumber} from "../_constant_operand";
import {checkNotEscaped} from "../_escape_character";
import {FieldChain} from "./field_chain";

export class FieldLength {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): number | undefined {
    const field = node.findDirectExpression(Expressions.SimpleFieldChain2);
    if (field) {
      const type = FieldChain.runSyntax(field, input, ReferenceType.DataReadReference);
      checkOffsetLengthType(type, field, input);
    }
    return this.value(node, input);
  }

  /** the length given by a number or a constant, undefined for a variable and for "*" */
  public static value(node: ExpressionNode, input: SyntaxInput): number | undefined {
    const field = node.findDirectExpression(Expressions.SimpleFieldChain2);
    if (field) {
      return constantNumber(field, input);
    } else if (this.isFull(node)) {
      return undefined;
    }
    const children = node.getChildren();
    return parseInt(children[children.length - 2].getLastToken().getStr(), 10);
  }

  /** the length "*", the rest of the field */
  public static isFull(node: ExpressionNode): boolean {
    const children = node.getChildren();
    return children[children.length - 2]?.getLastToken().getStr() === "*";
  }
}

// An offset or length is converted to i, which a time stamp of type utclong cannot be
export function checkOffsetLengthType(type: AbstractType | undefined, field: ExpressionNode, input: SyntaxInput): void {
  checkNotEscaped(field, input);
  if (type instanceof UTCLongType) {
    const message = `"${field.concatTokens()}" of type utclong cannot be used as an offset or length`;
    input.issues.push(syntaxIssue(input, field.getFirstToken(), message));
  }
}
