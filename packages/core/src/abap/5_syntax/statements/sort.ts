import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Target} from "../expressions/target";
import {Dynamic} from "../expressions/dynamic";
import {StatementSyntax} from "../_statement_syntax";
import {AnyType, TableAccessType, TableType, UnknownType, VoidType} from "../../types/basic";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {ComponentChain} from "../expressions/component_chain";
import {TableExpression} from "../expressions/table_expression";

export class Sort implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findDirectExpressions(Expressions.Dynamic)) {
      Dynamic.runSyntax(s, input);
    }

    const tnode = node.findDirectExpression(Expressions.Target);
    if (tnode) {
      if (TableExpression.checkNotTable(input, tnode, "SORT")) {
        return;
      }
      const ttype = Target.runSyntax(tnode, input);
      if (ttype instanceof TableType) {
        if (ttype.getOptions()?.primaryKey?.type === TableAccessType.sorted) {
          const message = `Sorted table, already sorted`;
          input.issues.push(syntaxIssue(input, tnode.getFirstToken(), message));
          return;
        }
        const rowType = ttype.getRowType();
        if (!(rowType instanceof VoidType)
            && !(rowType instanceof UnknownType)
            && !(rowType instanceof AnyType)) {
          for (const component of node.findAllExpressions(Expressions.ComponentChain)) {
            ComponentChain.runSyntax(rowType, component, input);
          }
        }
      } else if (ttype !== undefined
          && !(ttype instanceof VoidType)
          && !(ttype instanceof UnknownType)
          && !(ttype instanceof AnyType)) {
        const message = "SORT, must be a internal table";
        input.issues.push(syntaxIssue(input, tnode.getFirstToken(), message));
        return;
      }
    }

  }
}