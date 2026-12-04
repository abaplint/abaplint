import {seq, tok, starPrio, Expression} from "../combi";
import {Dash} from "../../1_lexer/tokens";
import {Field} from ".";
import {IStatementRunnable} from "../statement_runnable";

/** name of a field group, can contain dashes, "FIELD-GROUPS op-raster." */
export class FieldGroupName extends Expression {
  public getRunnable(): IStatementRunnable {
    return seq(Field, starPrio(seq(tok(Dash), Field)));
  }
}
