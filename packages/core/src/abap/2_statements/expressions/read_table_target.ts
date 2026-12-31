import {Expression, altPrio, seq, optPrio, ver, AlsoIn} from "../combi";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {FSTarget} from "./fstarget";
import {Target} from "./target";

export class ReadTableTarget extends Expression {
  public getRunnable(): IStatementRunnable {

    const elseUnassign = ver(Release.v757, "ELSE UNASSIGN", {also: AlsoIn.OpenABAP});

    const target = altPrio(seq("ASSIGNING", FSTarget, optPrio("CASTING"), optPrio(elseUnassign)),
                           seq(optPrio("REFERENCE"), "INTO", Target),
                           "TRANSPORTING NO FIELDS");

    return target;
  }
}