import {CDSAnnotation, CDSEnumeration, CDSName, CDSType} from ".";
import {Expression, optPrio, seq, star} from "../../abap/2_statements/combi";
import {IStatementRunnable} from "../../abap/2_statements/statement_runnable";

/** CDS simple type, or CDS enumerated type with ENUM */
export class CDSDefineType extends Expression {
  public getRunnable(): IStatementRunnable {
    return seq(star(CDSAnnotation), "DEFINE", "TYPE", CDSName, ":", CDSType, optPrio(CDSEnumeration), optPrio(";"));
  }
}
