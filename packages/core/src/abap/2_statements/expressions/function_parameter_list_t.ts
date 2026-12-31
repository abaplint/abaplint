import {plus} from "../combi";
import {ParameterListT} from "./parameter_list_t";
import {FunctionParameterT} from "./function_parameter_t";
import {IStatementRunnable} from "../statement_runnable";

/** ParameterListT of CALL FUNCTION, IMPORTING, CHANGING and TABLES */
export class FunctionParameterListT extends ParameterListT {
  public getRunnable(): IStatementRunnable {
    return plus(FunctionParameterT);
  }
}
