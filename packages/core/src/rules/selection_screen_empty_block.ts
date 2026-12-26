import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {StatementNode} from "../abap/nodes";
import {SelectionScreen} from "../abap/2_statements/statements";
import {Comment, Empty} from "../abap/2_statements/statements/_statement";
import {BlockName} from "../abap/2_statements/expressions";

export class SelectionScreenEmptyBlockConf extends BasicRuleConfig {
}

export class SelectionScreenEmptyBlock extends ABAPRule {
  private conf = new SelectionScreenEmptyBlockConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "selection_screen_empty_block",
      title: "Empty selection screen block",
      shortDescription: "Checks for selection screen blocks without contents",
      tags: [RuleTag.SingleFile],
      badExample: `SELECTION-SCREEN: BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-t01.
SELECTION-SCREEN: END OF BLOCK b1.`,
      goodExample: `SELECTION-SCREEN: BEGIN OF BLOCK b1 WITH FRAME TITLE TEXT-t01.
  PARAMETERS p_foo TYPE c.
SELECTION-SCREEN: END OF BLOCK b1.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: SelectionScreenEmptyBlockConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    const stack: {statement: StatementNode, name: string, hasContent: boolean}[] = [];

    for (const statement of file.getStatements()) {
      const s = statement.get();
      if (s instanceof Comment || s instanceof Empty) {
        continue;
      }

      if (s instanceof SelectionScreen) {
        const concat = statement.concatTokens().toUpperCase();
        if (concat.startsWith("SELECTION-SCREEN BEGIN OF BLOCK ")
            || concat.startsWith("SELECTION-SCREEN BEGIN OF TABBED BLOCK ")) {
          if (stack.length > 0) {
            stack[stack.length - 1].hasContent = true;
          }
          const name = statement.findFirstExpression(BlockName)?.concatTokens() ?? "";
          stack.push({statement, name, hasContent: false});
          continue;
        }
        if (concat.startsWith("SELECTION-SCREEN END OF BLOCK ")) {
          const endName = statement.findFirstExpression(BlockName)?.concatTokens().toUpperCase() ?? "";
          for (let i = stack.length - 1; i >= 0; i--) {
            if (stack[i].name.toUpperCase() === endName) {
              const open = stack[i];
              stack.splice(i);
              if (!open.hasContent) {
                const message = open.name ? `Empty selection screen block "${open.name}"` : "Empty selection screen block";
                issues.push(Issue.atStatement(file, open.statement, message, this.getMetadata().key, this.conf.severity));
              }
              break;
            }
          }
          continue;
        }
      }

      if (stack.length > 0) {
        stack[stack.length - 1].hasContent = true;
      }
    }

    return issues;
  }
}
