import {IStatement} from "./_statement";
import {verNotLang, seq, plus} from "../combi";
import {FieldGroupName} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class FieldGroup implements IStatement {

  public getMatcher(): IStatementRunnable {
    const ret = seq("FIELD-GROUPS", plus(FieldGroupName));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
