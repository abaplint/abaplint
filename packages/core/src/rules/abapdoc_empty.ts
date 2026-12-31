import * as Statements from "../abap/2_statements/statements";
import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {Comment} from "../abap/2_statements/statements/_statement";
import {StatementNode} from "../abap/nodes";

export class AbapdocEmptyConf extends BasicRuleConfig {
}

export class AbapdocEmpty extends ABAPRule {

  private conf = new AbapdocEmptyConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "abapdoc_empty",
      title: "Empty ABAP Doc",
      shortDescription: `Reports ABAP Doc that documents nothing.`,
      extendedInformation: `A system warns "Empty documentation is not allowed" for

* a @parameter whose text after the bar is empty, "! @parameter name |
* an ABAP Doc block whose lines are all empty, a lone "!
* an empty "! as the last line of a block, directly in front of the declaration

An empty "! between two lines with text, used to separate paragraphs, is fine.

Only checks ABAP Doc inside class definitions and interfaces, and in front of them.`,
      tags: [RuleTag.SingleFile],
      badExample: `"!
CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    "! Does something
    "! @parameter client |
    "!
    METHODS run IMPORTING client TYPE i.
ENDCLASS.`,
      goodExample: `"! Some class
CLASS zcl_foo DEFINITION PUBLIC.
  PUBLIC SECTION.
    "! Does something
    "!
    "! @parameter client | the client
    METHODS run IMPORTING client TYPE i.
ENDCLASS.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: AbapdocEmptyConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    const statements = file.getStatements();

    let definition = false;
    let block: StatementNode[] = [];
    for (const statement of statements) {
      const type = statement.get();
      if (type instanceof Comment && statement.getFirstToken().getStr().startsWith(`"!`)) {
        const last = block[block.length - 1];
        if (last !== undefined && last.getFirstToken().getRow() + 1 !== statement.getFirstToken().getRow()) {
          block = [];
        }
        block.push(statement);
        continue;
      }

      // the block documents this statement, inside a definition or in front of one
      const documents = type instanceof Statements.ClassDefinition || type instanceof Statements.Interface;
      if (block.length > 0 && (definition === true || documents === true)) {
        issues.push(...this.checkBlock(file, block));
      }
      block = [];

      if (documents === true) {
        definition = true;
      } else if (type instanceof Statements.EndClass || type instanceof Statements.EndInterface) {
        definition = false;
      }
    }

    return issues;
  }

  private checkBlock(file: ABAPFile, block: StatementNode[]): Issue[] {
    const issues: Issue[] = [];
    const texts = block.map(s => s.getFirstToken().getStr().substring(2).trim());
    const message = "Empty documentation is not allowed";

    if (texts.every(t => t === "")) {
      const token = block[0].getFirstToken();
      issues.push(Issue.atToken(file, token, message, this.getMetadata().key, this.conf.severity));
      return issues;
    }

    for (let i = 0; i < block.length; i++) {
      if (texts[i].match(/^@parameter\s+\S+\s*\|$/i) !== null) {
        const token = block[i].getFirstToken();
        issues.push(Issue.atToken(file, token, message + ", the @parameter has no text", this.getMetadata().key, this.conf.severity));
      }
    }

    if (texts[texts.length - 1] === "") {
      const token = block[block.length - 1].getFirstToken();
      issues.push(Issue.atToken(file, token, message + ", remove the empty last line", this.getMetadata().key, this.conf.severity));
    }

    return issues;
  }

}
