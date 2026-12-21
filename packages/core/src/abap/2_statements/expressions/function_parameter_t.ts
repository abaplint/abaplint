import {seq} from "../combi";
import {Target} from "./target";
import {ParameterT} from "./parameter_t";
import {FunctionParameterName} from "./function_parameter_name";
import {IStatementRunnable} from "../statement_runnable";

/** ParameterT of CALL FUNCTION, IMPORTING, CHANGING and TABLES */
export class FunctionParameterT extends ParameterT {
  public getRunnable(): IStatementRunnable {
    return seq(FunctionParameterName, "=", Target);
  }
}
