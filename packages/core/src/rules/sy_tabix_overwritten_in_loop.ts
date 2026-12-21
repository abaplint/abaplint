import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {Issue} from "../issue";
import {BasicRuleConfig} from "./_basic_rule_config";
import {ABAPRule} from "./_abap_rule";
import {IRuleMetadata, RuleTag} from "./_irule";
import {StatementNode} from "../abap/nodes/statement_node";
import {TokenNode} from "../abap/nodes/token_node";
import {Comment, IStatement, MacroCall, Unknown} from "../abap/2_statements/statements/_statement";
import {ABAPFile} from "../abap/abap_file";
import {endsLoop, isProcedureBoundary, startsLoop} from "./_statement_blocks";

export class SyTabixOverwrittenInLoopConf extends BasicRuleConfig {
}

type Branch = {open: (new () => IStatement)[], close: new () => IStatement};

const BRANCHES: Branch[] = [
  {open: [Statements.If], close: Statements.EndIf},
  {open: [Statements.Case, Statements.CaseType], close: Statements.EndCase},
  {open: [Statements.Try], close: Statements.EndTry},
];

export class SyTabixOverwrittenInLoop extends ABAPRule {
  private conf = new SyTabixOverwrittenInLoopConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "sy_tabix_overwritten_in_loop",
      title: "INDEX sy-tabix in a LOOP after sy-tabix was overwritten",
      shortDescription: `Reports MODIFY, INSERT or READ TABLE itab INDEX sy-tabix in LOOP AT itab after another statement set sy-tabix`,
      extendedInformation: `In a LOOP AT itab, sy-tabix is the index of the current row only until another statement sets it.
A READ TABLE, APPEND, INSERT or COLLECT on another table in the loop body sets sy-tabix to the index of
that table's row, and a MODIFY, INSERT or READ TABLE on the loop's table with INDEX sy-tabix then works
on a different row. A statement on the loop's table inside a nested LOOP uses the index of the nested loop.

Reported: MODIFY itab ... INDEX sy-tabix, INSERT ... INTO itab INDEX sy-tabix and READ TABLE itab ... INDEX sy-tabix,
where itab is the table of an enclosing LOOP AT, and the closest statement before it in the loop body that sets
sy-tabix is a READ TABLE, APPEND, INSERT or COLLECT on another table, or the statement is inside a nested LOOP
over another table. The statements before are followed out of IF, CASE and TRY blocks, and into the ones that
ended before; the other branches of a block the statement is in are skipped.

Not reported:
* the closest statement that sets sy-tabix works on the same table, as READ TABLE itab ... directly followed by MODIFY itab ... INDEX sy-tabix
* sy-tabix copied to a variable after LOOP and the variable used as the index
* statements inside a nested LOOP, DO, WHILE or SELECT that ended before, after a nested loop ends sy-tabix is restored
* method, function module and subroutine calls, which may set sy-tabix as well
* DELETE itab INDEX sy-tabix, see delete_index_in_loop`,
      tags: [RuleTag.SingleFile],
      badExample: `LOOP AT lt_a INTO ls_a.
  READ TABLE lt_b INTO ls_b INDEX 1.
  ls_a-value = ls_b-value.
  MODIFY lt_a FROM ls_a INDEX sy-tabix.
ENDLOOP.`,
      goodExample: `LOOP AT lt_a INTO ls_a.
  DATA(lv_tabix) = sy-tabix.
  READ TABLE lt_b INTO ls_b INDEX 1.
  ls_a-value = ls_b-value.
  MODIFY lt_a FROM ls_a INDEX lv_tabix.
ENDLOOP.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: SyTabixOverwrittenInLoopConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    const statements = file.getStatements();

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      const s = statement.get();
      if (!(s instanceof Statements.ModifyInternal
          || s instanceof Statements.InsertInternal
          || s instanceof Statements.ReadTable)
          || this.byTabix(statement) === false) {
        continue;
      }
      const table = this.tableName(statement);
      if (table === undefined) {
        continue;
      }

      const message = this.check(i, statements, table);
      if (message !== undefined) {
        issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity));
      }
    }

    return issues;
  }

////////////////

  private byTabix(statement: StatementNode): boolean {
    const children = statement.getChildren();
    for (let i = 0; i < children.length - 1; i++) {
      const child = children[i];
      if (child instanceof TokenNode && child.getFirstToken().getStr().toUpperCase() === "INDEX") {
        return children[i + 1].concatTokens().toUpperCase() === "SY-TABIX";
      }
    }
    return false;
  }

  /** the table a statement reads or changes, upper case */
  private tableName(statement: StatementNode): string | undefined {
    const node = statement.get() instanceof Statements.ReadTable
      ? statement.findDirectExpression(Expressions.SimpleSource2) ?? statement.findDirectExpression(Expressions.Source)
      : statement.findDirectExpression(Expressions.Target);
    return node?.concatTokens().toUpperCase();
  }

  /** READ TABLE, APPEND, INSERT and COLLECT set sy-tabix */
  private setsTabix(statement: StatementNode): boolean {
    const s = statement.get();
    return s instanceof Statements.ReadTable
      || s instanceof Statements.Append
      || s instanceof Statements.InsertInternal
      || s instanceof Statements.Collect;
  }

  /** follows the statements before the one at the index back to the enclosing LOOP AT, the message if reported */
  private check(index: number, statements: readonly StatementNode[], table: string): string | undefined {
    let setter: StatementNode | undefined = undefined;
    let depth = 0;

    for (let i = index - 1; i >= 0; i--) {
      const statement = statements[i];
      const s = statement.get();

      if (s instanceof Comment) {
        continue;
      } else if (s instanceof Unknown || s instanceof MacroCall || isProcedureBoundary(statement)) {
        return undefined;
      } else if (endsLoop(statement)) {
        // a loop that ended before, skip it
        const start = this.findOpening(i, statements);
        if (start === undefined) {
          return undefined;
        }
        i = start;
        continue;
      } else if (s instanceof Statements.Loop) {
        if (setter !== undefined) {
          return this.loopTables(i, statements).includes(table)
            ? `sy-tabix is set by the ${this.describe(setter)} in line ${setter.getStart().getRow()},`
              + ` not the index of the loop over ${table.toLowerCase()}`
            : undefined;
        }
        const inner = statement.findDirectExpression(Expressions.LoopSource)?.concatTokens().toUpperCase();
        if (inner === undefined || inner === table) {
          return undefined;
        }
        return this.loopTables(i, statements).includes(table)
          ? `sy-tabix is the index of the nested loop over ${inner.toLowerCase()}, not of the loop over ${table.toLowerCase()}`
          : undefined;
      } else if (startsLoop(statement)
          && !(s instanceof Statements.Do || s instanceof Statements.While || s instanceof Statements.SelectLoop)) {
        // LOOP AT SCREEN, a LOOP of an extract, PROVIDE or WITH around the statement, DO, WHILE and SELECT are passed
        return undefined;
      }

      const branch = BRANCHES.find(b => s instanceof b.close);
      if (branch !== undefined) {
        depth++;
        continue;
      } else if (BRANCHES.some(b => b.open.some(o => s instanceof o))) {
        if (depth > 0) {
          depth--;
        }
        continue;
      } else if (depth === 0 && this.isBranch(statement)) {
        // the other branches of the block around are not run before the statement
        const start = this.findOpening(i, statements);
        if (start === undefined) {
          return undefined;
        }
        i = start;
        continue;
      }

      if (setter === undefined && this.setsTabix(statement)) {
        const name = this.tableName(statement);
        if (name === undefined || name === table) {
          return undefined;
        }
        setter = statement;
      } else if (statement.get() instanceof Statements.Move
          && statement.findDirectExpression(Expressions.Target)?.concatTokens().toUpperCase() === "SY-TABIX") {
        return undefined;
      }
    }
    return undefined;
  }

  private isBranch(statement: StatementNode): boolean {
    const s = statement.get();
    return s instanceof Statements.Else
      || s instanceof Statements.ElseIf
      || s instanceof Statements.When
      || s instanceof Statements.WhenOthers
      || s instanceof Statements.WhenType
      || s instanceof Statements.Catch
      || s instanceof Statements.Cleanup;
  }

  /** index of the statement opening the block the statement at the index ends or continues */
  private findOpening(index: number, statements: readonly StatementNode[]): number | undefined {
    let depth = 0;
    for (let i = index - 1; i >= 0; i--) {
      const statement = statements[i];
      const s = statement.get();
      if (isProcedureBoundary(statement)) {
        return undefined;
      } else if (endsLoop(statement) || BRANCHES.some(b => s instanceof b.close)) {
        depth++;
      } else if (this.opensBlock(statement)) {
        if (depth === 0) {
          return i;
        }
        depth--;
      }
    }
    return undefined;
  }

  private opensBlock(statement: StatementNode): boolean {
    const s = statement.get();
    return BRANCHES.some(b => b.open.some(o => s instanceof o)) || startsLoop(statement);
  }

  /** the tables of the LOOP AT at the index and the ones around it */
  private loopTables(index: number, statements: readonly StatementNode[]): string[] {
    const tables: string[] = [];
    for (let i: number | undefined = index; i !== undefined; i = this.findOpening(i, statements)) {
      const statement = statements[i];
      if (statement.get() instanceof Statements.Loop) {
        const source = statement.findDirectExpression(Expressions.LoopSource);
        if (source !== undefined) {
          tables.push(source.concatTokens().toUpperCase());
        }
      }
    }
    return tables;
  }

  private describe(statement: StatementNode): string {
    const s = statement.get();
    if (s instanceof Statements.ReadTable) {
      return "READ TABLE";
    } else if (s instanceof Statements.Append) {
      return "APPEND";
    } else if (s instanceof Statements.InsertInternal) {
      return "INSERT";
    }
    return "COLLECT";
  }

}
