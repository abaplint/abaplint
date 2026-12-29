import {seq, opt, starPrio, tok, regex as reg, Expression} from "../combi";
import {Dash} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {TableBody} from "./table_body";
import {FieldLength} from "./field_length";

/** a selection table as a condition by itself, the short form of IN, "s_num" for "num IN s_num". Takes any
 * field, like FieldSub, syntax checks that it is a selection table. NOT is the operator and not a field here */
export class SelectionTable extends Expression {
  public getRunnable(): IStatementRunnable {
    return seq(reg(/^(?!NOT$)\*?!?&?(\/\w+\/)?[a-zA-Z_%$\?][\w%$\$\*]*$/i),
               starPrio(seq(tok(Dash), reg(/^[\w%$\$\*]+$/))),
               opt(FieldLength),
               opt(TableBody));
  }
}
