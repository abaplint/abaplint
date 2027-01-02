import {WPlus} from "../../1_lexer/tokens";
import {regex as reg, Expression, altPrio, seq, tok} from "../combi";
import {IStatementRunnable} from "../statement_runnable";

export class SQLFieldName extends Expression {
  public getRunnable(): IStatementRunnable {
    // column of a common table expression, "+cte~field" or "+cte~*"
    const cteField = seq(tok(WPlus), reg(/^\w+~(\/\w+\/)?(\w+|\*)$/i));
    // only digits is a number and not a column, the name of a column can start with a digit
    return altPrio(cteField,
                   reg(/^(?!(?:\d+|FROM|INTO|HAVING|FOR|DISTINCT|UNION|INTERSECT|EXCEPT|NOT|WHEN|CASE|AS|APPENDING|WHERE|EXISTS|INSERT|MODIFY)$)(\/\w+\/)?(\*?\w+~(\/\w+\/)?(\w+|\*)|\w+)$/i));
  }
}
