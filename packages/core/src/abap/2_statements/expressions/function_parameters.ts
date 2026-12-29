import {seq, optPrio, Expression} from "../combi";
import {FunctionParameterListT, ParameterListExceptions, FunctionExporting} from ".";
import {IStatementRunnable} from "../statement_runnable";

export class FunctionParameters extends Expression {
  public getRunnable(): IStatementRunnable {

    const exporting = seq("EXPORTING", FunctionExporting);
    const importing = seq("IMPORTING", FunctionParameterListT);
    const changing = seq("CHANGING", FunctionParameterListT);
    const tables = seq("TABLES", FunctionParameterListT);
    const exceptions = seq("EXCEPTIONS", ParameterListExceptions);
    const long = seq(optPrio(exporting),
                     optPrio(importing),
                     optPrio(tables),
                     optPrio(changing),
                     optPrio(exceptions));

    return long;
  }
}