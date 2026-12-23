import {IStatement} from "./_statement";
import {verNotLang, seq, alt, per} from "../combi";
import {SimpleSource3, Source} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class SetDataset implements IStatement {

  public getMatcher(): IStatementRunnable {
    const position = seq("POSITION", alt(Source, "END OF FILE"));
    const attributes = seq("ATTRIBUTES", SimpleSource3);

    const ret = seq("SET DATASET", Source, per(position, attributes));
    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
