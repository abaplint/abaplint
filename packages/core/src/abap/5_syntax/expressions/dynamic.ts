import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {FieldChain} from "./field_chain";
import {ReferenceType} from "../_reference";
import {SyntaxInput} from "../_syntax_input";
import {checkNotEscaped} from "../_escape_character";
import {AbstractType} from "../../types/basic/_abstract_type";

export class Dynamic {
  /** returns the type of the data object in the parentheses, undefined for a literal
   * @param escapable the escape character is possible inside the parentheses in ABAP SQL, "FROM (!name)", and in
   * SELECT-OPTIONS, elsewhere it is not */
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, escapable = false): AbstractType | undefined {

    if (escapable === false) {
      this.checkNotEscaped(node, input);
    }

    const chain = node.findDirectExpression(Expressions.FieldChain);
    if (chain) {
      return FieldChain.runSyntax(chain, input, ReferenceType.DataReadReference);
    }

    return undefined;
  }

  /** reports the escape character in front of the name in the parentheses, "(!name)" */
  public static checkNotEscaped(node: ExpressionNode, input: SyntaxInput): void {
    const name = node.getChildren()[1];
    if (name instanceof ExpressionNode) {
      checkNotEscaped(name, input);
    }
  }

  /** the names in parentheses of INSERT, MODIFY and DELETE in ABAP SQL. The escape character is not possible for the
   * name of the database table */
  public static runDatabaseChange(node: StatementNode, input: SyntaxInput): void {
    const table = node.findFirstExpression(Expressions.DatabaseTable)?.getFirstChild();
    for (const d of this.findOutsideTableExpressions(node)) {
      this.runSyntax(d, input, d !== table);
    }
  }

  /** the names in parentheses of a statement, without the ones in a table expression, "tab[ (name) = 1 ]", these are read
   * together with the table expression */
  public static findOutsideTableExpressions(node: StatementNode | ExpressionNode): ExpressionNode[] {
    return node.findAllExpressionsMulti([Expressions.Dynamic, Expressions.TableExpression])
      .filter(e => e.get() instanceof Expressions.Dynamic);
  }
}
