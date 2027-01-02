import * as Statements from "../abap/2_statements/statements";
import {Comment} from "../abap/2_statements/statements/_statement";
import * as Structures from "../abap/3_structures/structures";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {Issue} from "../issue";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {StatementNode} from "../abap/nodes/statement_node";

const READ = ["EC CI_SEL_NESTED", "EC CI_SROFC_NESTED"];
const CHANGE = ["EC CI_IMUD_NESTED"];

export class DbOperationInLoopConf extends BasicRuleConfig {
}

export class DbOperationInLoop extends ABAPRule {

  private conf = new DbOperationInLoopConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "db_operation_in_loop",
      title: "Database operation in loop",
      shortDescription: `Database operation in LOOP/DO/WHILE`,
      extendedInformation: `Pseudo comments accept a single statement, on any of its rows:
"#EC CI_SEL_NESTED or "#EC CI_SROFC_NESTED for SELECT, and
"#EC CI_IMUD_NESTED for INSERT, MODIFY, UPDATE and DELETE.`,
      pseudoComment: "EC CI_SEL_NESTED",
      tags: [RuleTag.SingleFile, RuleTag.Performance],
      badExample: `LOOP AT lt_items INTO DATA(ls_item).
  SELECT SINGLE name FROM zcustomer INTO @DATA(lv_name) WHERE id = @ls_item-customer_id.
ENDLOOP.`,
      goodExample: `ASSERT lines( lt_items ) > 0.
SELECT id, name FROM zcustomer INTO TABLE @DATA(lt_customers)
  FOR ALL ENTRIES IN @lt_items
  WHERE id = @lt_items-customer_id.

LOOP AT lt_items INTO DATA(ls_item).
  READ TABLE lt_customers INTO DATA(ls_customer) WITH KEY id = ls_item-customer_id.
ENDLOOP.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: DbOperationInLoopConf): void {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile) {
    const issues: Issue[] = [];

    const stru = file.getStructure();
    if (stru === undefined) {
      return issues;
    }

    const loops = stru.findAllStructures(Structures.Loop);
    loops.push(...stru.findAllStructures(Structures.Do));
    loops.push(...stru.findAllStructures(Structures.While));

    const comments = file.getStatements().filter(s => s.get() instanceof Comment);

    for (const l of loops) {
      const found = [
        ...this.notAccepted(l.findAllStatements(Statements.Select), READ, comments),
        ...this.notAccepted(l.findAllStatements(Statements.SelectLoop), READ, comments),
        ...this.notAccepted(l.findAllStatements(Statements.InsertDatabase), CHANGE, comments),
        ...this.notAccepted(l.findAllStatements(Statements.DeleteDatabase), CHANGE, comments),
        ...this.notAccepted(l.findAllStatements(Statements.UpdateDatabase), CHANGE, comments),
        ...this.notAccepted(l.findAllStatements(Statements.ModifyDatabase), CHANGE, comments),
      ][0];

      if (found) {
        const message = "Database operation in loop";
        issues.push(Issue.atStatement(file, found, message, this.getMetadata().key, this.conf.severity));
      }
    }

    return issues;
  }

  /** the statements without one of the pseudo comments, which can be on any row of the statement */
  private notAccepted(statements: readonly StatementNode[], pseudo: string[], comments: readonly StatementNode[]): StatementNode[] {
    return statements.filter(s => !comments.some(c =>
      c.getStart().getRow() >= s.getStart().getRow()
      && c.getStart().getRow() <= s.getEnd().getRow()
      && pseudo.some(p => c.concatTokens().toUpperCase().includes(p))));
  }

}
