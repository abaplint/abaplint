import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata} from "./_irule";
import {IRegistry} from "../_iregistry";
import {IObject} from "../objects/_iobject";
import {ABAPObject} from "../objects/_abap_object";
import {Table, TableCategory} from "../objects/table";
import {SyntaxLogic} from "../abap/5_syntax/syntax";
import {ISpaghettiScope} from "../abap/5_syntax/_spaghetti_scope";

export class ModifyKeyOnlyTableConf extends BasicRuleConfig {
}

export class ModifyKeyOnlyTable implements IRule {
  private conf = new ModifyKeyOnlyTableConf();
  protected reg: IRegistry;

  public getMetadata(): IRuleMetadata {
    return {
      key: "modify_key_only_table",
      title: "MODIFY on a table with key fields only",
      shortDescription: `Reports MODIFY on a database table whose fields are all key fields`,
      extendedInformation: `A row of such a table is all key, so there is nothing to change: MODIFY only ever inserts,
a row with the same key stays as it is. The extended program check reports
"Table ... contains only key fields. Entries can be inserted, but not modified".

Only MODIFY dbtab FROM wa and MODIFY dbtab FROM TABLE itab on a transparent table known to the project are checked,
include structures marked as key count as key fields, an append structure of the table counts as non-key fields.
Dynamic table names, unknown tables and UPDATE are not checked.`,
      badExample: `" ztab: MANDT, ID, NAME - all key fields
MODIFY ztab FROM @ls_row.`,
      goodExample: `INSERT ztab FROM @ls_row.`,
      tags: [],
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ModifyKeyOnlyTableConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    if (!(obj instanceof ABAPObject)) {
      return [];
    }

    let spaghetti: ISpaghettiScope | undefined = undefined;
    const output: Issue[] = [];

    for (const file of obj.getABAPFiles()) {
      for (const s of file.getStatements()) {
        if (!(s.get() instanceof Statements.ModifyDatabase)) {
          continue;
        }
        const databaseTable = s.findDirectExpression(Expressions.DatabaseTable);
        if (databaseTable === undefined || databaseTable.getFirstChild()?.get() instanceof Expressions.Dynamic) {
          continue;
        }
        const name = databaseTable.concatTokens().toUpperCase();
        const table = this.reg.getObject("TABL", name);
        if (!(table instanceof Table) || this.isKeyOnly(table) === false) {
          continue;
        }

        // the name must resolve to the database table, not to an internal table of the same name
        if (spaghetti === undefined) {
          spaghetti = new SyntaxLogic(this.reg, obj).run().spaghetti;
        }
        const start = databaseTable.getFirstToken().getStart();
        const scope = spaghetti.lookupPosition(start, file.getFilename());
        if (scope?.findTableReference(start) === undefined) {
          continue;
        }

        const message = "Table " + name + " contains only key fields. Entries can be inserted, but not modified";
        output.push(Issue.atStatement(file, s, message, this.getMetadata().key, this.conf.severity));
      }
    }

    return output;
  }

  private isKeyOnly(table: Table): boolean {
    if (table.getTableCategory() !== TableCategory.Transparent) {
      return false;
    }
    const fields = table.getFields();
    if (fields === undefined || fields.length === 0) {
      return false;
    }
    // an include marked as key makes all its components key fields, an .APPEND or an include not marked is non-key
    if (fields.some(f => f.KEYFLAG !== "X")) {
      return false;
    }
    return this.hasAppend(table.getName()) === false;
  }

  /** an append structure in the project adds non-key fields to the table */
  private hasAppend(name: string): boolean {
    for (const o of this.reg.getObjectsByType("TABL")) {
      if (o instanceof Table
          && o.getTableCategory() === TableCategory.Append
          && o.getXML()?.match(/<SQLTAB>([^<]+)<\/SQLTAB>/)?.[1]?.toUpperCase() === name.toUpperCase()) {
        return true;
      }
    }
    return false;
  }

}
