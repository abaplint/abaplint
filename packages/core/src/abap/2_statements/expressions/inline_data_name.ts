import {seq, tok, plusPrio} from "../combi";
import {ComponentName, Field} from ".";
import {TargetField} from "./target_field";
import {Dash} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";

/** name with dashes in an inline declaration, eg. "DATA(lv-a)", names without dashes are a plain TargetField.
 * It is a TargetField, so searching for the TargetField of the InlineData finds the full name */
export class InlineDataName extends TargetField {
  public getRunnable(): IStatementRunnable {
    return seq(Field, plusPrio(seq(tok(Dash), ComponentName)));
  }
}
