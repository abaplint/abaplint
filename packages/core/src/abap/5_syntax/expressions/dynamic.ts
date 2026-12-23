import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {FieldChain} from "./field_chain";
import {ReferenceType} from "../_reference";
import {SyntaxInput} from "../_syntax_input";
import {AbstractType} from "../../types/basic/_abstract_type";

export class Dynamic {
  // returns the type of the data object in the parentheses, undefined for a literal
  public static runSyntax(node: ExpressionNode, input: SyntaxInput): AbstractType | undefined {

    const chain = node.findDirectExpression(Expressions.FieldChain);
    if (chain) {
      return FieldChain.runSyntax(chain, input, ReferenceType.DataReadReference);
    }

    return undefined;
  }

  /** the names in parentheses of a statement, without the ones in a table expression, "tab[ (name) = 1 ]", these are read
   * together with the table expression */
  public static findOutsideTableExpressions(node: StatementNode | ExpressionNode): ExpressionNode[] {
    return node.findAllExpressionsMulti([Expressions.Dynamic, Expressions.TableExpression])
      .filter(e => e.get() instanceof Expressions.Dynamic);
  }
}
