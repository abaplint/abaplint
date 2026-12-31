import {IStatement} from "./_statement";
import {verNotLang, str, seq, opt, altPrio, per, optPrio} from "../combi";
import {SimpleSource3, Constant, FieldChain, Dynamic, Field, FieldSub, RadioGroupName, Modif, TypeName, SimpleSource1, SimpleFieldChain2, DatabaseTable, ConstantFieldLength, FieldOffset, FieldLength, UserCommand} from "../expressions";
import {LanguageVersion} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";

export class Parameter implements IStatement {

  public getMatcher(): IStatementRunnable {
    const para = altPrio("PARAMETER", "PARAMETERS");
    const def = seq("DEFAULT", altPrio(Constant, FieldChain));
    const radio = seq("RADIOBUTTON GROUP", RadioGroupName);
    const typeName = seq("TYPE", altPrio(TypeName, Dynamic), optPrio(FieldOffset), optPrio(FieldLength));
    // the field chain includes the offset and length
    const like = seq("LIKE", altPrio(FieldChain, Dynamic));
    const type = altPrio(typeName, like);
    const memory = seq("MEMORY ID", SimpleSource1);
    const listbox = str("AS LISTBOX");
    const cmd = seq("USER-COMMAND", UserCommand);
    const modif = seq("MODIF ID", Modif);
    const visible = seq("VISIBLE LENGTH", Constant);
    const length = seq("LENGTH", altPrio(Constant, SimpleFieldChain2));
    const match = seq("MATCHCODE OBJECT", Field);
    const decimals = seq("DECIMALS", SimpleSource3);
    const forTable = seq("FOR TABLE", DatabaseTable, opt("VALUE-REQUEST"));

    const perm = per(type,
                     def,
                     "OBLIGATORY",
                     match,
                     cmd,
                     length,
                     decimals,
                     radio,
                     memory,
                     modif,
                     listbox,
                     visible,
                     forTable,
                     "VALUE CHECK",
                     "NO-DISPLAY",
                     "AS CHECKBOX",
                     "LOWER CASE");

    const ret = seq(para,
                    FieldSub,
                    opt(ConstantFieldLength),
                    opt(perm));

    return verNotLang(LanguageVersion.Cloud, ret);
  }

}
