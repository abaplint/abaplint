import {Expression, seq, plus, alt, altPrio, ver, opt, AlsoIn, stopBefore} from "../combi";
import {Release} from "../../../version";
import {IStatementRunnable} from "../statement_runnable";
import {Dynamic} from "./dynamic";
import {SQLFieldName} from "./sql_field_name";
import {SQLField} from "./sql_field";
import {SQLGroupingSets} from "./sql_grouping_sets";

export class SQLGroupBy extends Expression {
  public getRunnable(): IStatementRunnable {
    const fieldName = seq(stopBefore("ORDER", "BY"), alt(SQLFieldName, Dynamic));

    const expr = ver(Release.v740sp02, SQLField, {also: AlsoIn.OpenABAP});
    // opt, not optPrio, the list can end before a blank separated "CONNECTION con", which is the addition
    // and not two more columns, CONNECTION can be a column name
    const newGroup = ver(Release.v740sp02,
                         seq("GROUP BY", expr, altPrio(plus(seq(",", expr)), opt(plus(fieldName)))),
                         {also: AlsoIn.OpenABAP});

    const old = seq(plus(seq(fieldName, ",")), fieldName);
    const oldGroup = seq("GROUP BY", altPrio(old, plus(fieldName)));

    const groupingSetsGroup = ver(Release.v772, seq("GROUP BY", SQLGroupingSets));

    return altPrio(groupingSetsGroup, newGroup, oldGroup);
  }
}
