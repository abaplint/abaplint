import {IStatement} from "./_statement";
import {altPrio, seq, verNotLang} from "../combi";
import {SimpleSource3, Source} from "../expressions";
import {IStatementRunnable} from "../statement_runnable";
import {LanguageVersion} from "../../../version";

export class TruncateDataset implements IStatement {

  public getMatcher(): IStatementRunnable {
    const position = altPrio("AT CURRENT POSITION", seq("AT POSITION", SimpleSource3));
    return verNotLang(LanguageVersion.Cloud, seq("TRUNCATE DATASET", Source, position));
  }

}
