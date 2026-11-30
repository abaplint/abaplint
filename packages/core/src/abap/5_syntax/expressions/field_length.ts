import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {ReferenceType} from "../_reference";
import {SyntaxInput} from "../_syntax_input";
import {constantNumber} from "../_constant_operand";
import {FieldChain} from "./field_chain";

export class FieldLength {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): number | undefined {
    const field = node.findDirectExpression(Expressions.SimpleFieldChain2);
    if (field) {
      FieldChain.runSyntax(field, input, ReferenceType.DataReadReference);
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