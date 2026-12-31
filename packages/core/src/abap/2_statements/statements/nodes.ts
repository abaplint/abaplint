import {IStatement} from "./_statement";
import {verNotLang, seq, optPrio} from "../combi";
import {Field, TypeName} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class Nodes implements IStatement {

  public getMatcher(): IStatementRunnable {
    const ret = seq("NODES", Field, optPrio(seq("TYPE", TypeName)));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
