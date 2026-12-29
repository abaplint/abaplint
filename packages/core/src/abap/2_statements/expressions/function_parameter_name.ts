import {seq, starPrio, tok} from "../combi";
import {Dash} from "../../1_lexer/tokens";
import {IStatementRunnable} from "../statement_runnable";
import {ParameterName} from "./parameter_name";

/** formal parameter name in CALL FUNCTION, the syntax check does not check these,
 *  so a name containing dashes, eg. "es-variant", is accepted and fails at runtime only */
export class FunctionParameterName extends ParameterName {
  public getRunnable(): IStatementRunnable {
    const name = super.getRunnable();
    return seq(name, starPrio(seq(tok(Dash), name)));
  }
}
