import {CDSAnnotation, CDSInteger, CDSName, CDSString} from ".";
import {Expression, altPrio, plus, seq, star} from "../../abap/2_statements/combi";
import {IStatementRunnable} from "../../abap/2_statements/statement_runnable";

/** the enumerated constants of a CDS enumerated type, ENUM followed by a block of "name = value;" */
export class CDSEnumeration extends Expression {
  public getRunnable(): IStatementRunnable {
    const constant = seq(star(CDSAnnotation), CDSName, "=", altPrio("INITIAL", CDSInteger, CDSString), ";");
    return seq("ENUM", "{", plus(constant), "}");
  }
}
