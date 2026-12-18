import {IStatement} from "./_statement";
import {verNotLang, seq, opt, altPrio} from "../combi";
import {Target, ParameterListS, Source, Dynamic} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class GetBadi implements IStatement {

  public getMatcher(): IStatementRunnable {
    const filters = seq("FILTERS", ParameterListS);
    const filterTable = seq("FILTER-TABLE", Source);
    const context = seq("CONTEXT", Source);
    const type = seq("TYPE", Dynamic);

    const head = seq("GET BADI", Target);
    const ret = altPrio(seq(head, type, opt(altPrio(filters, filterTable)), opt(context)),
                        seq(head, opt(filters), opt(context)));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
