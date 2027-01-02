import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {Dynamic} from "./dynamic";
import {DatabaseTable, DatabaseTableSource} from "./database_table";
import {SyntaxInput} from "../_syntax_input";
import {SQLCDSParameters} from "./sql_cds_parameters";

export class SQLFrom {

  public static runSyntax(node: ExpressionNode | StatementNode, input: SyntaxInput): DatabaseTableSource[] {
    const ret: DatabaseTableSource[] = [];
    const fromList = node.findAllExpressions(Expressions.SQLFromSource);
    for (const from of fromList) {
      for (const d of from.findAllExpressions(Expressions.Dynamic)) {
        Dynamic.runSyntax(d, input, true);
      }

      const dbtab = from.findFirstExpression(Expressions.DatabaseTable);
      const found = dbtab === undefined ? undefined : DatabaseTable.runSyntax(dbtab, input);
      if (dbtab !== undefined) {
        ret.push(found);
      }
      SQLCDSParameters.runSyntax(from, found, input);
    }
    return ret;
  }

}