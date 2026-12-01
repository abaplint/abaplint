import {WPlus} from "../../1_lexer/tokens";
import {regex as reg, Expression, altPrio, seq, tok} from "../combi";
import {IStatementRunnable} from "../statement_runnable";

export class SQLFieldName extends Expression {
  public getRunnable(): IStatementRunnable {
    // column of a common table expression, "+cte~field" or "+cte~*"
    const cteField = seq(tok(WPlus), reg(/^\w+~(\/\w+\/)?(\w+|\*)$/i));
    return altPrio(cteField,
                   reg(/^(?!(?:FROM|INTO|HAVING|FOR|DISTINCT|UNION|INTERSECT|EXCEPT|NOT|WHEN|CASE|AS|APPENDING|WHERE|CONNECTION|EXISTS|INSERT|MODIFY)$)(\/\w+\/)?(\*?\w+~(\/\w+\/)?(\w+|\*)|\w+)$/i));
  }
}
